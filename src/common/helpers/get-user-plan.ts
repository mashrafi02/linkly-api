import { DataSource } from 'typeorm';

export async function getUserPlan(
  dataSource: DataSource,
  userId: string,
): Promise<string> {
  const result = await dataSource.query<{ plan: string }[]>(
    `SELECT plan FROM users WHERE id = $1`,
    [userId],
  );
  return result?.[0]?.plan || 'free';
}