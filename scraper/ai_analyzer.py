"""
Gemini AI Deal Analyzer (google-genai SDK, gemini-2.5-flash Free Tier).

Evaluates each candidate hybrid listing for the Georgian used car market,
returns a structured 1.0-10.0 score, verdict, Georgian summary, pros, cons,
and red flags. Includes a deterministic fallback if Gemini is unavailable.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from typing import Literal

from pydantic import BaseModel, Field

from config import GEMINI_API_KEY, GEMINI_MODEL, MAX_BUDGET_USD, PREFERRED_MILEAGE_KM
from myauto_client import ScrapedCar

logger = logging.getLogger("hybridradar.ai")


class CarEvaluationSchema(BaseModel):
    score: float = Field(ge=1.0, le=10.0, description="Overall deal quality score from 1.0 to 10.0")
    verdict: Literal["MUST_BUY", "GOOD_DEAL", "FAIR", "AVOID"] = Field(
        description="MUST_BUY (>=8.5), GOOD_DEAL (7.0-8.4), FAIR (5.5-6.9), AVOID (<5.5)"
    )
    summary_ka: str = Field(
        description="2-3 concise sentences in natural Georgian summarizing why this deal is good or risky."
    )
    pros_ka: list[str] = Field(
        default_factory=list,
        description="2 to 4 short bullet points of advantages in Georgian.",
    )
    cons_ka: list[str] = Field(
        default_factory=list,
        description="1 to 3 short bullet points of disadvantages or things to inspect in Georgian.",
    )
    red_flags_ka: list[str] = Field(
        default_factory=list,
        description="Any serious warning signs in Georgian (e.g., salvage/crash hints, airbag deployed, battery risk, taxi use). Empty list if none.",
    )


@dataclass(frozen=True)
class AIAnalysisResult:
    score: float
    verdict: str
    summary_ka: str
    pros_ka: list[str]
    cons_ka: list[str]
    red_flags_ka: list[str]


SYSTEM_INSTRUCTION = """
შენ ხარ საქართველოს მეორადი ავტომობილების ბაზრის (MyAuto.ge, აშშ აუქციონები Copart/IAAI, ჰიბრიდების დიაგნოსტიკა) ექსპერტი-კონსულტანტი.
მყიდველი ეძებს საიმედო, ეკონომიურ ჰიბრიდულ მანქანას მაქსიმუმ $11,000 ბიუჯეტით (გამონაკლისი $11,500 მხოლოდ იდეალურ ვარიანტზე).

შეფასებისას გაითვალისწინე:
1. სრული ფასი (განბაჟების ჩათვლით) საქართველოს საბაზრო ფასთან მიმართებაში.
2. გარბენი (<= 160,000 კმ იდეალურია; 160,000-200,000 კმ ყურადღება სჭირდება ჰიბრიდულ ბატარეაზე).
3. მოდელის საიმედოობა (Toyota Camry/Corolla/Prius ჰიბრიდები ყველაზე გამძლეა; Honda Accord/Insight კარგია — Accord 2014-2018 ან კომპაქტური ვერსია პლუსია; Kia Niro / Hyundai Ioniq ეკონომიურია, მაგრამ DCT გადაცემათა კოლოფი შესამოწმებელია).
4. აღწერის ტექსტი: ეძებე წითელი ალმები (დარტყმული, აირბაგი გახსნილი, ჩანაძირი/flood, კატალიზატორი ამოღებული, ტაქსად ნამუშევარი, ბატარეა შესაცვლელი, სასწრაფოდ საეჭვოდ იაფად).
5. VIN კოდის არსებობა დიდი პლუსია (მყიდველი შეამოწმებს აუქციონის ისტორიას).

შეფასების შკალა:
- 8.5 - 10.0 (MUST_BUY): გამორჩეულად კარგი ფასი/მდგომარეობა, აუცილებლად სანახავი.
- 7.0 - 8.4 (GOOD_DEAL): კარგი, სამართლიანი შეთავაზება, ღირს შემოწმება.
- 5.5 - 6.9 (FAIR): საშუალო შეთავაზება, მცირე რისკებით ან ოდნავ მაღალი ფასით.
- 1.0 - 5.4 (AVOID): სარისკო, ძვირი ან სერიოზული წითელი ალმებით.

პასუხი დააბრუნე მკაცრად JSON ფორმატში, გამართული ქართულით.
""".strip()


class CarAIAnalyzer:
    def __init__(self) -> None:
        self._client = None
        if GEMINI_API_KEY:
            try:
                from google import genai

                self._client = genai.Client(api_key=GEMINI_API_KEY)
            except Exception as exc:
                logger.warning("Could not initialize google-genai client: %s", exc)

    def analyze(self, car: ScrapedCar) -> AIAnalysisResult:
        if not self._client:
            logger.info("GEMINI_API_KEY not set — using heuristic fallback for #%d", car.myauto_id)
            return self._heuristic_fallback(car)

        prompt = self._build_prompt(car)
        try:
            from google.genai import types

            response = self._client.models.generate_content(
                model=GEMINI_MODEL,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=SYSTEM_INSTRUCTION,
                    response_mime_type="application/json",
                    response_schema=CarEvaluationSchema,
                    temperature=0.25,
                ),
            )
            raw_text = (response.text or "").strip()
            parsed = CarEvaluationSchema.model_validate(json.loads(raw_text))
            return AIAnalysisResult(
                score=round(float(parsed.score), 1),
                verdict=parsed.verdict,
                summary_ka=parsed.summary_ka.strip(),
                pros_ka=[p.strip() for p in parsed.pros_ka if p.strip()][:4],
                cons_ka=[c.strip() for c in parsed.cons_ka if c.strip()][:3],
                red_flags_ka=[r.strip() for r in parsed.red_flags_ka if r.strip()][:4],
            )
        except Exception as exc:
            logger.warning("Gemini analysis failed for #%d (%s) — using fallback.", car.myauto_id, exc)
            return self._heuristic_fallback(car)

    @staticmethod
    def _build_prompt(car: ScrapedCar) -> str:
        customs_str = (
            "განბაჟებულია"
            if car.customs_cleared
            else f"განუბაჟებელია (სავარაუდო განბაჟება: ~${car.estimated_customs_usd})"
        )
        return (
            f"შეაფასე შემდეგი განცხადება MyAuto.ge-დან:\n"
            f"- ავტომობილი: {car.title}\n"
            f"- მოდელი: {car.make} {car.model}\n"
            f"- წელი: {car.year}\n"
            f"- მითითებული ფასი: ${car.price_usd:,}\n"
            f"- განბაჟება: {customs_str}\n"
            f"- სრული ფასი (განბაჟებით): ${car.total_landed_price_usd:,}\n"
            f"- გარბენი: {car.mileage_km:,} კმ\n"
            f"- ძრავი: {car.engine_volume_cc / 1000:.1f}L ({car.fuel_type})\n"
            f"- გადაცემათა კოლოფი: {car.transmission}\n"
            f"- ლოკაცია: {car.location}\n"
            f"- VIN კოდი: {car.vin or 'არ არის მითითებული'}\n"
            f"- მყიდველის შენიშვნა: {car.rule_notes}\n"
            f"- გამყიდველის აღწერა:\n{car.description or 'აღწერა არ არის მითითებული.'}"
        )

    @staticmethod
    def _heuristic_fallback(car: ScrapedCar) -> AIAnalysisResult:
        """Rule-based fallback scorer when Gemini API is unavailable."""
        score = 6.8
        pros: list[str] = []
        cons: list[str] = []
        red_flags: list[str] = []

        if car.total_landed_price_usd <= 9500:
            score += 1.0
            pros.append(f"მიმზიდველი სრული ფასი (${car.total_landed_price_usd:,})")
        elif car.total_landed_price_usd <= MAX_BUDGET_USD:
            score += 0.4
            pros.append("ჯდება $11,000 სამიზნე ბიუჯეტში")
        else:
            score -= 0.4
            cons.append("სრული ფასი $11,000-ზე ოდნავ მაღალია")

        if car.mileage_km <= 120_000:
            score += 0.8
            pros.append(f"დაბალი გარბენი ({car.mileage_km:,} კმ)")
        elif car.mileage_km <= PREFERRED_MILEAGE_KM:
            score += 0.3
            pros.append(f"კარგი გარბენი ({car.mileage_km:,} კმ)")
        else:
            score -= 0.5
            cons.append("გარბენი 160,000 კმ-ს აღემატება — შეამოწმეთ ჰიბრიდული ბატარეა")

        if car.customs_cleared:
            score += 0.3
            pros.append("უკვე განბაჟებულია — დამატებითი ხარჯის გარეშე")
        else:
            cons.append(f"საჭიროებს განბაჟებას (~${car.estimated_customs_usd:,})")

        if car.vin:
            score += 0.3
            pros.append("მითითებულია VIN კოდი ისტორიის შესამოწმებლად")
        else:
            cons.append("VIN კოდი არ არის მითითებული — მოითხოვეთ გამყიდველისგან")

        desc_lower = (car.description or "").lower()
        danger_keywords = {
            "აირბაგ": "აღწერაში ნახსენებია აირბაგი — შეამოწმეთ უსაფრთხოება",
            "airbag": "აღწერაში ნახსენებია airbag",
            "ჩანაძირ": "ჩანაძირი ავტომობილის რისკი",
            "flood": "შესაძლო ჩანაძირი (flood)",
            "ბატარეა შესაცვლელ": "ჰიბრიდული ბატარეა საჭიროებს შეცვლას",
            "კატალიზატორის გარეშე": "კატალიზატორი ამოღებულია",
        }
        for kw, warning in danger_keywords.items():
            if kw in desc_lower:
                score -= 1.8
                red_flags.append(warning)

        score = round(max(1.0, min(9.5, score)), 1)
        if score >= 8.5:
            verdict = "MUST_BUY"
        elif score >= 7.0:
            verdict = "GOOD_DEAL"
        elif score >= 5.5:
            verdict = "FAIR"
        else:
            verdict = "AVOID"

        summary = (
            f"{car.year} წლის {car.make} {car.model} სრული ფასით ${car.total_landed_price_usd:,} "
            f"და {car.mileage_km:,} კმ გარბენით. ყიდვამდე რეკომენდებულია VIN ისტორიისა და ჰიბრიდული ბატარეის დიაგნოსტიკა."
        )
        return AIAnalysisResult(
            score=score,
            verdict=verdict,
            summary_ka=summary,
            pros_ka=pros[:4],
            cons_ka=cons[:3],
            red_flags_ka=red_flags[:4],
        )
