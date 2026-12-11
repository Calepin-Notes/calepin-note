# 2026-12-11 — Bouton principal : survol lisible

- `BaseButton` (variante `primary`) n'éclaircit plus son fond au survol (`bg-coral-deep/90`, contraste 4,13:1, sous le seuil AA de 4,5:1). Le fond reste celui du thème et un liseré intérieur marque le survol.
- Le défaut ressortait dans le test e2e de l'assistant de premier lancement : la souris reste sur « Suivant » pendant le contrôle axe.
- Test : `BaseButton.spec.ts`.
