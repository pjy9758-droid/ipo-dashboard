export const NAMES: Record<string, string>;
export function alertText(a: { jobs: { name: string; conclusion: string; steps?: { name: string; conclusion: string }[] }[]; soft: string; url: string }): { key: string; text: string } | undefined;
