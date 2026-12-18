export function factualCompanyBrief(profile: {
  businessName: string;
  niche?: string;
  description?: string;
  targetAudience?: string;
  offer?: string;
  tone?: string;
  goals?: string;
  forbiddenTopics?: string;
  language?: string;
}): string {
  const fields: Array<[string, string | undefined]> = [
    ["Компания", profile.businessName],
    ["Ниша", profile.niche],
    ["Описание", profile.description],
    ["Аудитория", profile.targetAudience],
    ["Предложение", profile.offer],
    ["Тон", profile.tone],
    ["Цели", profile.goals],
    ["Запретные темы", profile.forbiddenTopics],
    ["Язык", profile.language],
  ];
  return fields
    .filter(([, value]) => value?.trim())
    .map(([label, value]) => `${label}: ${value!.trim()}`)
    .join("\n");
}
