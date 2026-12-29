export interface PoolState {
  yesPool: number;
  noPool: number;
}

export interface BuyQuote {
  sharesOut: number;
  avgPrice: number;
  newYesPool: number;
  newNoPool: number;
  newYesProb: number;
  newNoProb: number;
  potentialPayout: number;
  potentialProfit: number;
}

export interface SellQuote {
  pointsOut: number;
  avgPrice: number;
  newYesPool: number;
  newNoPool: number;
  newYesProb: number;
  newNoProb: number;
}

/**
 * Returns implied probabilities (0..1) from current AMM pool reserves.
 * YES price = noPool / (yesPool + noPool) because less YES in pool means higher YES demand.
 */
export function getProbabilities(pool: PoolState): { yesProb: number; noProb: number } {
  const total = pool.yesPool + pool.noPool;
  if (total <= 0) return { yesProb: 0.5, noProb: 0.5 };
  const yesProb = pool.noPool / total;
  const noProb = pool.yesPool / total;
  return {
    yesProb: Math.min(0.99, Math.max(0.01, yesProb)),
    noProb: Math.min(0.99, Math.max(0.01, noProb)),
  };
}

/**
 * Complete-set CPMM buy quote:
 * User spends `pointsAmount` to mint `pointsAmount` YES + `pointsAmount` NO shares,
 * keeps the target side, and swaps the opposite side into the pool.
 */
export function quoteBuy(
  pool: PoolState,
  side: "YES" | "NO",
  pointsAmount: number
): BuyQuote {
  if (pointsAmount <= 0 || !Number.isFinite(pointsAmount)) {
    throw new Error("Trade amount must be greater than 0");
  }

  const k = pool.yesPool * pool.noPool;
  let newYesPool = pool.yesPool;
  let newNoPool = pool.noPool;
  let sharesOut = 0;

  if (side === "YES") {
    newNoPool = pool.noPool + pointsAmount;
    newYesPool = k / newNoPool;
    const extraYes = pool.yesPool - newYesPool;
    sharesOut = pointsAmount + extraYes;
  } else {
    newYesPool = pool.yesPool + pointsAmount;
    newNoPool = k / newYesPool;
    const extraNo = pool.noPool - newNoPool;
    sharesOut = pointsAmount + extraNo;
  }

  const { yesProb, noProb } = getProbabilities({
    yesPool: newYesPool,
    noPool: newNoPool,
  });

  return {
    sharesOut: round4(sharesOut),
    avgPrice: round4(pointsAmount / sharesOut),
    newYesPool,
    newNoPool,
    newYesProb: yesProb,
    newNoProb: noProb,
    potentialPayout: round2(sharesOut),
    potentialProfit: round2(sharesOut - pointsAmount),
  };
}

/**
 * Exact inverse of quoteBuy:
 * User sells `sharesAmount` of `side` back to the pool and receives `pointsOut` points.
 * Solves (targetPool + sharesAmount - P) * (otherPool - P) = k for P < otherPool.
 */
export function quoteSell(
  pool: PoolState,
  side: "YES" | "NO",
  sharesAmount: number
): SellQuote {
  if (sharesAmount <= 0 || !Number.isFinite(sharesAmount)) {
    throw new Error("Shares amount must be greater than 0");
  }

  const targetPool = side === "YES" ? pool.yesPool : pool.noPool;
  const otherPool = side === "YES" ? pool.noPool : pool.yesPool;

  const b = targetPool + otherPool + sharesAmount;
  const discriminant = b * b - 4 * sharesAmount * otherPool;
  const pointsOut = (b - Math.sqrt(Math.max(0, discriminant))) / 2;

  if (pointsOut <= 0 || pointsOut >= otherPool) {
    throw new Error("Insufficient pool liquidity for this sell size");
  }

  const newTargetPool = targetPool + sharesAmount - pointsOut;
  const newOtherPool = otherPool - pointsOut;

  const newYesPool = side === "YES" ? newTargetPool : newOtherPool;
  const newNoPool = side === "YES" ? newOtherPool : newTargetPool;

  const { yesProb, noProb } = getProbabilities({
    yesPool: newYesPool,
    noPool: newNoPool,
  });

  return {
    pointsOut: round2(pointsOut),
    avgPrice: round4(pointsOut / sharesAmount),
    newYesPool,
    newNoPool,
    newYesProb: yesProb,
    newNoProb: noProb,
  };
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}
