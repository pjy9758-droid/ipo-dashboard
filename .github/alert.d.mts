export const NAMES: Record<string, string>;
export function alertText(a: { jobs: { name: string; conclusion: string; steps?: { name: string; conclusion: string }[] }[]; soft: string; url: string; problems?: { name: string; what: string }[] }): { key: string; text: string } | undefined;
