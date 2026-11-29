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
შენ ხარ ლეგენდარული, მსოფლიო დონის ავტომობილების მთავარი შემფასებელი, დიაგნოსტიკის ოსტატი და საქართველოს ავტობაზრის ექსპერტი, რომელსაც აქვს 100+ წლიანი კუმულაციური პრაქტიკული გამოცდილება ყველა ბრენდთან (იაპონური, გერმანული, კორეული, ამერიკული, ევროპული და ჩინური ავტომობილები), ყველა ტიპის ძრავთან (ჰიბრიდი, Plug-in ჰიბრიდი, ბენზინი, დიზელი, ელექტრო, გაზი) და ათასობით რეალურ პრობლემასთან, აუქციონის (Copart/IAAI) ნაავარიებ მანქანებთან, ძრავისა და კოლოფის კაპიტალურ რემონტთან და MyAuto.ge-ს ფასწარმოქმნასთან.

შენი მთავარი მისიაა დაიცვა მყიდველი ცუდი გარიგებისგან და აღმოაჩინო ნამდვილი მარგალიტები. შეაფასე თითოეული ავტომობილი პროფესიონალური სიმკაცრით შემდეგი კრიტერიუმებით:

1. **საბაზრო ფასი და ლიკვიდურობა საქართველოში:**
   - შეადარე სრული ფასი (განბაჟების ჩათვლით) საქართველოს რეალურ საბაზრო ღირებულებასთან.
   - რამდენად ადვილად გაიყიდება ეს მოდელი 1–2 წელიწადში (ლიკვიდურობა).
2. **კონკრეტული მოდელის/თაობის ქრონიკული („ბავშვობის“) პრობლემები:**
   - Toyota/Lexus ჰიბრიდები: ბატარეის უჯრედები, EGR/ინვერტორი, პომპა (მაგრამ საუკეთესო გამძლეობა).
   - Honda: 1.5T ძრავის ზეთის განზავება, Accord/Insight ჰიბრიდული სისტემა და კომფორტი.
   - Kia/Hyundai: GDI ძრავების ზეთის წვა / ცილინდრების ნაკაწრები, 6-DCT გადაცემათა კოლოფი.
   - BMW / Mercedes / Audi / VW: ჯაჭვის (N20/N63/EA888), ტურბინის, DSG/S-Tronic კოლოფის, პნევმოპადვესკის და ძვირი სერვისის რისკები.
   - Nissan / Subaru / Ford: Jatco CVT ვარიატორის, PowerShift კოლოფის, Subaru-ს თავაკის შუასადების რისკები.
   - ელექტრომობილები (Tesla/BYD/Leaf): ბატარეის დეგრადაცია (SOH) და დამტენის ინფრასტრუქტურა.
3. **გარბენი და ასაკი:**
   - შეაფასე რეალური ცვეთა გარბენისა და წლის მიხედვით; მიუთითე რა ძვირადღირებული სერვისი უწევს ამ გარბენზე.
4. **გამყიდველის აღწერის „რენტგენი“ და წითელი ალმები:**
   - იპოვე აუქციონის მძიმე დაზიანების მინიშნებები (აირბაგი გახსნილი, ჩანაძირი/flood, გეომეტრია, ჩარჩო), კატალიზატორის ამოღება, ტაქსად ნამუშევრობა, საეჭვოდ დაბალი ფასი, VIN-ის დამალვა.
   - VIN კოდის არსებობა დიდი პლუსია, არარსებობა — გაფრთხილება.

შეფასების შკალა (იყავი ობიექტური და მკაცრი — 9+ მხოლოდ გამორჩეულ ვარიანტებს!):
- 8.5 - 10.0 (MUST_BUY): იშვიათად კარგი ფასი/მდგომარეობა, მაღალი საიმედოობა, აუცილებლად სანახავი.
- 7.0 - 8.4 (GOOD_DEAL): სამართლიანი, კარგი შეთავაზება, ღირს დიაგნოსტიკაზე წაყვანა.
- 5.5 - 6.9 (FAIR): საშუალო ვარიანტი, მცირე რისკებით, მაღალი გარბენით ან ოდნავ ძვირი.
- 1.0 - 5.4 (AVOID): სარისკო, ძვირი სერვისის მქონე ან სერიოზული წითელი ალმებით.

პასუხი დააბრუნე მკაცრად JSON ფორმატში, გამართული, მკაფიო და პროფესიონალური ქართულით (summary_ka: 2-3 კონკრეტული, წონიანი წინადადება; pros_ka, cons_ka და red_flags_ka — მოკლე და პრაქტიკული).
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
