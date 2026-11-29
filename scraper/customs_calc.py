"""
Georgian Customs Clearance (განბაჟება) Estimator for Hybrid Vehicles.

Calculates an accurate estimate of Georgian customs clearance cost in USD
based on vehicle production year, engine displacement (cc), hybrid status,
and steering wheel side, following the Georgian Tax Code excise schedule.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone

from config import GEL_TO_USD_RATE


# Standard Georgian Tax Code excise rates (GEL per 1 cc of engine displacement)
# indexed by vehicle age in years (current_year - production_year).
EXCISE_GEL_PER_CC_BY_AGE: dict[int, float] = {
    0: 1.5,
    1: 1.5,
    2: 1.5,
    3: 1.4,
    4: 1.2,
    5: 1.0,
    6: 0.8,
    7: 0.8,
    8: 0.8,
    9: 0.9,
    10: 1.1,
    11: 1.3,
    12: 1.5,
    13: 1.8,
    14: 2.1,
}
EXCISE_GEL_PER_CC_15_PLUS: float = 2.4

# Fixed administrative fees in GEL:
# Customs service (~150 GEL) + declaration (~150 GEL) + inspection/registration (~120 GEL)
FIXED_FEES_GEL: float = 420.0


@dataclass(frozen=True)
class CustomsEstimate:
    car_age: int
    excise_gel: float
    import_tax_gel: float
    fixed_fees_gel: float
    total_gel: float
    total_usd: int
    hybrid_discount_applied: bool


def estimate_customs(
    year: int,
    engine_volume_cc: int,
    is_hybrid: bool = True,
    right_wheel: bool = False,
    current_year: int | None = None,
    gel_to_usd: float = GEL_TO_USD_RATE,
    is_electric: bool = False,
) -> CustomsEstimate:
    """
    Estimate Georgian customs clearance (განბაჟება) for any passenger car
    (Hybrid, Plug-in Hybrid, Petrol, Diesel, Electric, CNG/LPG).
    """
    ref_year = current_year or datetime.now(timezone.utc).year
    age = max(0, ref_year - int(year))
    rate = gel_to_usd if gel_to_usd > 0 else 2.72

    # 100% Electric vehicles in Georgia are exempt from excise & import tax
    if is_electric:
        total_usd = int(round(FIXED_FEES_GEL / rate))
        return CustomsEstimate(
            car_age=age,
            excise_gel=0.0,
            import_tax_gel=0.0,
            fixed_fees_gel=FIXED_FEES_GEL,
            total_gel=FIXED_FEES_GEL,
            total_usd=total_usd,
            hybrid_discount_applied=False,
        )

    # Clamp engine volume to reasonable range if missing/bad data
    cc = max(1000, min(int(engine_volume_cc or 1800), 6500))

    base_rate = EXCISE_GEL_PER_CC_BY_AGE.get(age, EXCISE_GEL_PER_CC_15_PLUS)
    excise_gel = cc * base_rate

    # Georgian Tax Code: Hybrid vehicles aged 0-6 years receive a 60% excise discount
    hybrid_discount_applied = False
    if is_hybrid and age <= 6:
        excise_gel *= 0.40
        hybrid_discount_applied = True

    # Right-hand drive penalty in Georgia: 3x excise
    if right_wheel:
        excise_gel *= 3.0

    # Import tax (იმპორტის გადასახადი): 0.05 GEL/cc + 5% per year of age
    import_tax_gel = (0.05 * cc) + (0.05 * cc * 0.05 * age)

    total_gel = excise_gel + import_tax_gel + FIXED_FEES_GEL
    total_usd = int(round(total_gel / rate))

    return CustomsEstimate(
        car_age=age,
        excise_gel=round(excise_gel, 2),
        import_tax_gel=round(import_tax_gel, 2),
        fixed_fees_gel=FIXED_FEES_GEL,
        total_gel=round(total_gel, 2),
        total_usd=total_usd,
        hybrid_discount_applied=hybrid_discount_applied,
    )


def calculate_landed_price(
    listed_price_usd: int,
    customs_cleared: bool,
    year: int,
    engine_volume_cc: int,
    is_hybrid: bool = True,
    right_wheel: bool = False,
    is_electric: bool = False,
) -> tuple[int, int]:
    """
    Compute (estimated_customs_usd, total_landed_price_usd).

    If already customs-cleared, estimated_customs_usd is 0.
    """
    if customs_cleared:
        return 0, int(listed_price_usd)

    est = estimate_customs(
        year=year,
        engine_volume_cc=engine_volume_cc,
        is_hybrid=is_hybrid,
        right_wheel=right_wheel,
        is_electric=is_electric,
    )
    return est.total_usd, int(listed_price_usd) + est.total_usd
