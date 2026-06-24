// Simple profanity filter - extend with more words as needed
const PROFANITY_LIST = [
  'fuck', 'shit', 'ass', 'bitch', 'damn', 'crap', 'bastard', 'dick', 'cock',
  'pussy', 'whore', 'slut', 'nigger', 'faggot', 'retard', 'cunt',
];

const PERSONAL_INFO_PATTERNS = [
  /\b\d{3}[-.]?\d{3}[-.]?\d{4}\b/g, // Phone numbers
  /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, // Email addresses
  /\b(?:instagram|ig|insta|snapchat|snap|twitter|tiktok|facebook|fb|whatsapp|telegram|discord)[\s:@]?\s*[@]?[a-zA-Z0-9._]+/gi, // Social media handles
];

export function containsProfanity(text: string): boolean {
  const lowerText = text.toLowerCase();
  return PROFANITY_LIST.some((word) => {
    const regex = new RegExp(`\\b${word}\\b`, 'i');
    return regex.test(lowerText);
  });
}

export function filterProfanity(text: string): string {
  let filtered = text;
  PROFANITY_LIST.forEach((word) => {
    const regex = new RegExp(`\\b${word}\\b`, 'gi');
    filtered = filtered.replace(regex, '*'.repeat(word.length));
  });
  return filtered;
}

export function containsPersonalInfo(text: string): boolean {
  return PERSONAL_INFO_PATTERNS.some((pattern) => pattern.test(text));
}

export function validateMessage(text: string): { isValid: boolean; warning?: string } {
  if (containsProfanity(text)) {
    return { isValid: false, warning: 'Please keep the conversation respectful.' };
  }
  
  if (containsPersonalInfo(text)) {
    return { isValid: false, warning: 'For your safety, please avoid sharing personal information.' };
  }
  
  return { isValid: true };
}
