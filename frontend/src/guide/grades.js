export const gradeSystems = { Trad: 'UK trad', Sport: 'French sport', Boulder: 'Font' };

function withPlus(values) {
  return values.split(' ').flatMap((value) => [value, value + '+']);
}

export const grades = {
  Trad: [
    'M',
    'D',
    'VD',
    'HVD',
    'MS',
    'S',
    'HS',
    'MVS',
    'VS',
    'HVS',
    ...Array.from({ length: 12 }, (_, i) => 'E' + (i + 1)),
  ],
  Sport: ['1', '2', '3', ...withPlus('4 5 5a 5b 5c 6a 6b 6c 7a 7b 7c 8a 8b 8c 9a 9b 9c').slice(0, -1)],
  Boulder: ['1', '2', ...withPlus('3 4 5 6A 6B 6C 7A 7B 7C 8A 8B 8C'), '9A'],
};

export const technicalGrades = [3, 4, 5, 6, 7].flatMap((n) => ['a', 'b', 'c'].map((suffix) => n + suffix));

export function validGrade(type, grade) {
  if (!Object.hasOwn(grades, type) || typeof grade !== 'string') return false;
  const [main, technical, ...rest] = grade.split(' ');
  return (
    grades[type].includes(main) &&
    !rest.length &&
    (technical === undefined || (type === 'Trad' && technicalGrades.includes(technical)))
  );
}
