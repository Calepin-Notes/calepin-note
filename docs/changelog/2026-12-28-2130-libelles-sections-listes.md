# 2026-12-28 : un seul style de libellé, d'en-tête de section et de liste déroulante (#312)

- Note ouverte : « Tags » a le même libellé que « Carnet » et « Statut » (12 px, `cocoa-soft`).
- Barre latérale : la section « Carnets » se replie depuis son titre, avec le même chevron que Statut, Tags et Agents IA. L'état est gardé sur l'appareil ; créer un carnet déplie la section.
- Listes déroulantes : `BaseSelect` dessine la même flèche et les mêmes marges que `BaseSearchSelect`, partout où il sert (note, réglages, dialogues). Le menu reste celui du navigateur.
- Sur téléphone, la valeur de « Carnet » passe à 16 px, comme celle de « Statut ».
- Le choix de la langue (`LocaleSwitcher.vue`) passe par `BaseSelect`.
- Test ajouté : `web/e2e/field_styles.spec.ts`.
