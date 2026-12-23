/** Message de retour transmis par l'URL après une action (?ok=… ou ?erreur=…). */
export function Message({ ok, erreur }: { ok?: string; erreur?: string }) {
  if (erreur) return <p className="bande bg-signal">{erreur}</p>;
  if (ok) return <p className="bande bg-violet">{ok}</p>;
  return null;
}

/** Message d'erreur lisible à partir d'une erreur Supabase (les verrous SQL renvoient des phrases en français). */
export function texteErreur(e: { message?: string } | null | undefined, defaut = "Action impossible") {
  const m = e?.message ?? "";
  return m && !/^(JWT|permission denied|new row violates)/i.test(m) ? m.slice(0, 200) : defaut;
}
