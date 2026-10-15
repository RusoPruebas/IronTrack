export interface PlateCount {
  weight: number;
  color: string;
  labelColor: string;
  countPerSide: number;
  totalPlates: number;
}

export const STANDARD_PLATES = [
  { weight: 25, color: '#dc2626', labelColor: '#ffffff' }, // Rojo
  { weight: 20, color: '#2563eb', labelColor: '#ffffff' }, // Azul
  { weight: 15, color: '#eab308', labelColor: '#000000' }, // Amarillo
  { weight: 10, color: '#16a34a', labelColor: '#ffffff' }, // Verde
  { weight: 5, color: '#f8fafc', labelColor: '#000000' },  // Blanco
  { weight: 2.5, color: '#171717', labelColor: '#ffffff' }, // Negro
  { weight: 1.25, color: '#94a3b8', labelColor: '#000000' }, // Gris/Cromo
];

export function calculatePlates(
  targetWeight: number,
  barWeight = 20,
  availablePlates = STANDARD_PLATES
): {
  platesPerSide: PlateCount[];
  actualWeight: number;
  remainder: number;
  weightPerSide: number;
} {
  if (targetWeight <= barWeight) {
    return {
      platesPerSide: [],
      actualWeight: barWeight,
      remainder: 0,
      weightPerSide: 0,
    };
  }

  const neededTotal = targetWeight - barWeight;
  let remainingPerSide = neededTotal / 2;
  const result: PlateCount[] = [];

  for (const plate of availablePlates) {
    if (remainingPerSide >= plate.weight) {
      const count = Math.floor(remainingPerSide / plate.weight);
      if (count > 0) {
        result.push({
          weight: plate.weight,
          color: plate.color,
          labelColor: plate.labelColor,
          countPerSide: count,
          totalPlates: count * 2,
        });
        remainingPerSide = Number((remainingPerSide - count * plate.weight).toFixed(2));
      }
    }
  }

  const platesTotalWeight = result.reduce((sum, p) => sum + p.weight * p.countPerSide * 2, 0);
  const actualWeight = barWeight + platesTotalWeight;
  const remainder = Number((targetWeight - actualWeight).toFixed(2));

  return {
    platesPerSide: result,
    actualWeight,
    remainder,
    weightPerSide: platesTotalWeight / 2,
  };
}

export function calculate1RM(weight: number, reps: number): {
  epley: number;
  brzycki: number;
  lombardi: number;
  average: number;
  percentages: { percent: number; weight: number; targetReps: number }[];
} {
  if (weight <= 0 || reps <= 0) {
    return { epley: 0, brzycki: 0, lombardi: 0, average: 0, percentages: [] };
  }

  if (reps === 1) {
    const e = weight;
    return {
      epley: e,
      brzycki: e,
      lombardi: e,
      average: e,
      percentages: generatePercentages(e),
    };
  }

  const epley = Math.round(weight * (1 + reps / 30));
  const brzycki = reps < 37 ? Math.round(weight * (36 / (37 - reps))) : epley;
  const lombardi = Math.round(weight * Math.pow(reps, 0.1));
  const average = Math.round((epley + brzycki + lombardi) / 3);

  return {
    epley,
    brzycki,
    lombardi,
    average,
    percentages: generatePercentages(average),
  };
}

function generatePercentages(oneRepMax: number) {
  const percentMap = [
    { percent: 100, targetReps: 1 },
    { percent: 95, targetReps: 2 },
    { percent: 90, targetReps: 4 },
    { percent: 85, targetReps: 6 },
    { percent: 80, targetReps: 8 },
    { percent: 75, targetReps: 10 },
    { percent: 70, targetReps: 12 },
    { percent: 65, targetReps: 15 },
  ];

  return percentMap.map((item) => ({
    ...item,
    weight: Math.round((oneRepMax * (item.percent / 100)) * 2) / 2, // round to 0.5kg
  }));
}
