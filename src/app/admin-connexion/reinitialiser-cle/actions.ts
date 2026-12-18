"use server";
export type RecoveryState = { error: string | null };
export async function rotateSuperAdminAccessKey(
  _previous: RecoveryState,
  _form: FormData,
): Promise<RecoveryState> {
  void _previous;
  void _form;
  return { error: "Cette procédure a été désactivée." };
}
