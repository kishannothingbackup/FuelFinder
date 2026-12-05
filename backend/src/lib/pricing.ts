export interface PriceCalculationInput {
  quantityMl: number;
  pricePerLitrePaise: number;
  deliveryChargePaise: number;
  freeAbovePaise?: number | null;
  platformFeePaise?: number;
  discountPaise?: number;
}

export interface PriceBreakdown {
  petrolSubtotalPaise: number;
  deliveryChargePaise: number;
  feesPaise: number;
  discountPaise: number;
  totalAmountPaise: number;
}

/**
 * Pure integer paise arithmetic to avoid floating-point rounding bugs.
 * Example: 1500 ml * 10000 paise/L / 1000 = 15000 paise (Rs 150.00).
 */
export function calculateOrderPrice(input: PriceCalculationInput): PriceBreakdown {
  const petrolSubtotalPaise = Math.round((input.quantityMl * input.pricePerLitrePaise) / 1000);
  const effectiveDeliveryPaise =
    input.freeAbovePaise != null && petrolSubtotalPaise >= input.freeAbovePaise
      ? 0
      : input.deliveryChargePaise;
  const feesPaise = input.platformFeePaise ?? 0;
  const discountPaise = Math.min(input.discountPaise ?? 0, petrolSubtotalPaise + effectiveDeliveryPaise + feesPaise);
  const totalAmountPaise = Math.max(0, petrolSubtotalPaise + effectiveDeliveryPaise + feesPaise - discountPaise);

  return {
    petrolSubtotalPaise,
    deliveryChargePaise: effectiveDeliveryPaise,
    feesPaise,
    discountPaise,
    totalAmountPaise,
  };
}
