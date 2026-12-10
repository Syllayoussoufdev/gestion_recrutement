# Dossier d'Architecture Technique & Documentation de Livraison
## Plateforme de Recrutement Multi-Cabinets — STRATOS CONSEIL

| Élément | Valeur |
| :--- | :--- |
| **Projet** | Plateforme de Recrutement Multi-Cabinets (`stratos-conseil`) |
| **Client principal** | Stratos Conseil (Cabinet n°1 / Pilote) |
| **Version** | `v0.1.0` |
| **Date de livraison** | 06/12/2026 |
| **URL de production** | https://stratosco.syllayoussouf.com/ |
| **Dépôt Git** | `https://github.com/Syllayoussoufdev/gestion_recrutement.git` (branche `main`) |

---

## 0. Présentation du Projet & Objectifs

### 0.1 Contexte et entreprise cliente
**Stratos Conseil** est un cabinet de recrutement et de conseil en ressources humaines opérant sur le marché ivoirien et ouest-africain (fuseau horaire par défaut configuré sur `Africa/Abidjan`). Initialement, la gestion des missions de placement reposait sur des outils dispersés (tableurs, échanges d'e-mails, suivi manuel des entretiens).

Le projet consiste en une **plateforme web privée multi-cabinets (SaaS / marque blanche) et multi-rôles** centralisant l'ensemble du cycle de recrutement : du sourcing candidat jusqu'à la clôture de mission, en passant par les évaluations techniques à barème, la soumission de shortlists avec consentement candidat et la planification d'entretiens.

### 0.2 Secteur d'activité, cible et modèle économique
- **Secteur d'activité :** Recrutement, chasse de têtes et conseil RH (B2B / B2C).
- **Cibles :**
  - **Cabinets de recrutement** (Stratos Conseil en tant que cabinet pilote n°1, puis cabinets tiers en marque blanche).
  - **Entreprises clientes** (DRH, responsables opérationnels) consultant leurs shortlists et planifiant les entretiens.
  - **Candidats** passant des tests d'évaluation, gérant leurs consentements et réservant leurs créneaux d'entretien.
- **Modèle économique :** Outil métier interne pour Stratos Conseil en phase pilote, conçu dès l'origine en architecture multi-tenant (`Agency`) pour être proposé en marque blanche (logo, palette de couleurs, fuseau horaire, expéditeur d'e-mails personnalisables) à d'autres cabinets de recrutement ou prestataires RH.

### 0.3 Objectifs métier et techniques
- **Objectifs métier :**
  - Centraliser entreprises clientes, offres d'emploi, vivier candidats, candidatures et historique d'échanges.
  - Industrialiser la présélection via des évaluations en ligne notées de manière déterministe et explicable (sans décision automatique de rejet).
  - Encadrer la présentation client par un consentement explicite du candidat et une anonymisation configurable.
  - Mesurer la performance du cabinet via des indicateurs réels (délai offre → shortlist, taux de complétion des tests, taux de présence aux entretiens, placements) exportables en Excel, PDF et CSV.
- **Objectifs techniques :**
  - Isolation stricte des données entre cabinets (règle R1) avec réponse HTTP `404` sur toute tentative d'accès croisé.
  - Protection des documents sensibles (CV, diplômes) par stockage privé authentifié et liens signés à durée limitée (10 minutes).
  - Traçabilité complète des actions critiques (`AuditLog`) et outils de conformité RGPD (durée de rétention, purge contrôlée).

---

## 1. Dossier d'Architecture Technique (DAT)

### 1.1 Stack technique
Les versions ci-dessous proviennent directement du fichier `package.json` du dépôt :

| Couche | Technologie | Version exacte | Rôle |
| :--- | :--- | :--- | :--- |
| **Framework Full-Stack** | Next.js (App Router) | `15.5.28` | Rendu SSR/RSC, routage pages & API REST |
| **Bibliothèque UI** | React / React DOM | `19.3.1` | Composants interactifs côté client |
| **Langage** | TypeScript | `5.9.3` | Typage statique strict (`tsc --noEmit`) |
| **Base de données** | PostgreSQL (Neon Serverless) | Cloud | Stockage relationnel managé |
| **ORM** | Prisma / `@prisma/client` | `6.19.3` | Schéma, migrations et couche d'accès typée |
| **Styles & UI** | Tailwind CSS / `@tailwindcss/postcss` | `4.3.3` | Design system utilitaire & thèmes cabinet |
| **Composants & Icônes** | `@radix-ui/react-slot`, `lucide-react`, `clsx`, `tailwind-merge`, `class-variance-authority` | `^1.5.0` / `1.61.0` / `2.1.1` / `3.7.0` / `0.7.1` | Primitives UI accessibles et icônes |
| **Authentification** | `jose` + `bcryptjs` | `6.2.13` / `3.0.3` | JWT HS256 en cookie `HttpOnly` + hachage mots de passe |
| **Validation** | `zod` | `3.25.76` | Validation stricte des payloads API |
| **Stockage privé** | `cloudinary` | `2.11.0` | Upload signé & livraison `authenticated` des CV/documents |
| **E-mails** | `resend` | `6.34.1` | Envoi d'e-mails transactionnels (invitations, tests, RDV) |
| **Exports & Rendu** | `exceljs`, `jspdf`, `marked` | `4.4.0` / `4.2.1` / `^18.1.1` | Génération de rapports `.xlsx`, `.pdf` et rendu Markdown |
| **Outillage scripts** | `tsx` | `4.23.15` | Exécution du seed et des scripts de tests TypeScript |

### 1.2 Architecture globale

```text
+-----------------------------------------------------------------------------+
|                         NAVIGATEURS (Desktop / Mobile)                      |
|  [Espace /platform]  [Espace /admin]  [Espace /client]  [Espace /candidat]  |
|  [Accès publics par jeton : /login, /invite/[token], /test/[t], /rdv/[t]]   |
+--------------------------------------+--------------------------------------+
                                       | HTTPS + Cookie HttpOnly (JWT)
                                       v
+-----------------------------------------------------------------------------+
|                       NEXT.JS 15 APP ROUTER (Vercel)                        |
|                                                                             |
|  1. Middleware Edge (middleware.ts)                                         |
|     -> Vérifie le JWT (jose), contrôle le rôle et la présence d'agencyId    |
|                                                                             |
|  2. Routes API (app/api/*) & Server Components                              |
|     -> verifyOrigin() (CSRF) + checkRateLimit() (PostgreSQL)                |
|     -> Validation Zod + contrôle tokenVersion en base                       |
|     -> Couche d'isolation multi-tenant : forAgency(session) (lib/tenant.ts) |
|     -> Services métier : scoring.ts, interviews.ts, ics.ts, retention.ts,   |
|        export-excel.ts, export-pdf.ts, tokens.ts                            |
+------------------+--------------------------+-----------------------+-------+
                   |                          |                       |
         Prisma 6  |                SDK Signé |             API HTTPS |
                   v                          v                       v
+--------------------------+  +---------------------------+  +----------------+
|  PostgreSQL (Neon Cloud) |  |  Cloudinary (Privé)       |  |  Resend API    |
|  - 23 modèles métier     |  |  - Mode "authenticated"   |  |  - Invitations |
|  - Isolation agencyId    |  |  - URLs signées (10 min)  |  |  - Liens tests |
|  - AuditLog & RateLimit  |  |  - CV, photos, diplômes   |  |  - Confirm. RDV|
+--------------------------+  +---------------------------+  +----------------+
```

### 1.3 Modèle de données (MCD / MLD)
Le schéma Prisma (`prisma/schema.prisma`) définit **15 énumérations** et **23 modèles** PostgreSQL. Hormis `Agency` et `RateLimit`, tous les modèles métier portent un champ `agencyId` indexé garantissant l'étanchéité multi-cabinets.

| Modèle (Table) | Rôle métier | Champs clés & contraintes | Relations principales |
| :--- | :--- | :--- | :--- |
| `Agency` | Cabinet client (tenant) | `id`, `slug` (unique), `status`, `timezone`, `brandKey`, `logoUrl`, `anonymizeUntilInterest`, `showScoreToCandidate`, `retentionMonths`, `testRetentionMonths` | Parent de toutes les entités métier |
| `User` | Utilisateur authentifié | `id`, `email` (unique), `passwordHash`, `role`, `tokenVersion`, `isActive`, `agencyId?` (null si `PLATFORM_ADMIN`) | `Agency?`, `Company?`, `Candidate?` |
| `Company` | Entreprise cliente | `id`, `agencyId`, `name`, `sector`, `siret`, `archived` — Unique `(agencyId, siret)` | `Agency`, `CompanyContact[]`, `JobOffer[]`, `User[]` |
| `CompanyContact` | Interlocuteur entreprise | `id`, `agencyId`, `companyId`, `firstName`, `lastName`, `isPrimary` | `Company` (cascade) |
| `JobOffer` | Offre d'emploi | `id`, `agencyId`, `companyId`, `title`, `description`, `skills[]`, `contractType`, `status`, `assessmentId?` | `Company`, `Assessment?`, `Application[]`, `Shortlist[]` |
| `Candidate` | Fiche candidat | `id`, `agencyId`, `email`, `skills[]`, `cvPublicId`, `cvDeliveryType`, `archived`, `lastActivityAt` — Unique `(agencyId, email)` | `User?`, `Application[]`, `Document[]`, `Note[]`, `AssessmentAttempt[]` |
| `Application` | Candidature (pivot) | `id`, `agencyId`, `candidateId`, `jobOfferId`, `status` (13 états), `rejectionReason`, `overrideReason` — Unique `(candidateId, jobOfferId)` | `Candidate`, `JobOffer`, `ApplicationHistory[]`, `ShortlistItem[]`, `Interview[]` |
| `ApplicationHistory` | Historique pipeline | `id`, `agencyId`, `applicationId`, `fromStatus`, `toStatus`, `changedAt`, `changedByUserId`, `reason` | `Application` (cascade) |
| `Note` | Note interne / feedback | `id`, `agencyId`, `candidateId`, `authorId`, `content`, `tag` (`INTERNAL` \| `CLIENT_FEEDBACK`) | `Candidate` (cascade), `User` |
| `Document` | Document privé candidat | `id`, `agencyId`, `candidateId`, `label`, `publicId`, `resourceType`, `deliveryType` (`authenticated`), `mimeType`, `sizeBytes` | `Candidate` (cascade) |
| `Message` | Messagerie candidature | `id`, `agencyId`, `applicationId`, `candidateId`, `senderId`, `content`, `readAt` | `Application` (cascade), `Candidate`, `User` |
| `Assessment` | Modèle d'évaluation | `id`, `agencyId`, `title`, `durationMinutes`, `passPercent` (70), `reviewPercent` (50), `maxAttempts`, `shuffleQuestions`, `shuffleOptions` | `JobQuestion[]`, `JobOffer[]`, `AssessmentAttempt[]` |
| `JobQuestion` | Question d'évaluation | `id`, `agencyId`, `assessmentId`, `order`, `type` (4 types), `prompt`, `options` (JSON), `points`, `skillTag`, `rubric` | `Assessment` (cascade), `AttemptAnswer[]` |
| `AssessmentAttempt` | Passage de test candidat | `id`, `agencyId`, `tokenHash` (unique), `status`, `expiresAt`, `startedAt`, `submittedAt`, `consentAt`, `autoPoints`, `manualPoints`, `percent`, `suggestion` | `Assessment`, `Application` (cascade), `Candidate`, `AttemptAnswer[]` |
| `AttemptAnswer` | Réponse à une question | `id`, `agencyId`, `attemptId`, `questionId`, `answer` (JSON), `autoPoints`, `manualPoints`, `comment` — Unique `(attemptId, questionId)` | `AssessmentAttempt` (cascade), `JobQuestion` (cascade) |
| `Shortlist` | Dossier soumis au client | `id`, `agencyId`, `jobOfferId`, `createdById`, `title`, `message`, `status` (`DRAFT` \| `SENT`), `sentAt` | `JobOffer`, `User`, `ShortlistItem[]` |
| `ShortlistItem` | Candidat dans shortlist | `id`, `agencyId`, `shortlistId`, `applicationId`, `summary`, `showTestResult`, `showSubscores`, `cvShared`, `consentStatus`, `clientDecision`, `clientReason` — Unique `(shortlistId, applicationId)` | `Shortlist` (cascade), `Application` |
| `InterviewProposal` | Proposition de créneaux | `id`, `agencyId`, `applicationId`, `proposedByRole`, `status`, `expiresAt`, `tokenHash` (unique), `mode`, `locationOrLink` | `Application` (cascade), `InterviewSlot[]`, `Interview?` |
| `InterviewSlot` | Créneau horaire proposé | `id`, `agencyId`, `proposalId`, `startsAt` (UTC), `endsAt` (UTC), `isChosen` | `InterviewProposal` (cascade) |
| `Interview` | Entretien confirmé | `id`, `agencyId`, `applicationId`, `proposalId?` (unique), `startsAt`, `endsAt`, `timezone`, `mode`, `status`, `icsUid`, `cancelReason`, `resultNote` | `Application` (cascade), `InterviewProposal?` |
| `Invitation` | Invitation par jeton | `id`, `agencyId`, `email`, `role`, `tokenHash` (unique), `expiresAt`, `usedAt`, `companyId?`, `candidateId?` | `Agency`, `User` (`InvitedBy`) |
| `AuditLog` | Journal d'audit sécurité | `id`, `agencyId?`, `actorUserId?`, `action`, `targetType`, `targetId?`, `metadata` (JSON), `ipAddress`, `createdAt` | `Agency?`, `User?` |
| `RateLimit` | Limitation de débit | `key` (PK), `count`, `resetAt`, `updatedAt` | Autonome (serverless) |

### 1.4 Structure du code

```text
gestion recrutement/
├── app/                      # Next.js App Router (Pages RSC & API Routes)
│   ├── admin/                # Espace Cabinet (dashboard, candidats, entreprises, offres, évaluations, RDV, journal, paramètres)
│   ├── api/                  # 59 endpoints REST (admin, auth, candidat, client, documents, public)
│   ├── candidat/             # Portail Candidat (candidatures, consentements, documents, évaluations, profil, RDV)
│   ├── client/               # Portail Entreprise Cliente (offres, shortlists, dossiers, rendez-vous)
│   ├── invite/[token]/       # Activation de compte via jeton haché
│   ├── login/                # Page de connexion dynamique en marque blanche par cabinet
│   ├── platform/             # Espace Super-Administrateur Plateforme (gestion des cabinets)
│   ├── rdv/[token]/          # Réservation publique de créneau d'entretien (sans compte)
│   └── test/[token]/         # Passage public de test d'évaluation chronométré (sans compte)
├── components/               # Composants React découpés par domaine (admin, candidat, client, platform, ui)
├── docs/                     # Documentation de livraison (DAT Markdown & PDF)
├── lib/                      # Logique métier et infrastructure partagée
│   ├── auth.ts               # Helpers de session serveur & vérification tokenVersion
│   ├── cloudinary.ts         # Signature d'upload et génération d'URLs privées temporaires
│   ├── export-excel.ts       # Générateur de classeurs Excel (.xlsx) via ExcelJS
│   ├── export-pdf.ts         # Générateur de rapports PDF (.pdf) via jsPDF
│   ├── ics.ts                # Générateur de fichiers calendrier iCalendar (.ics)
│   ├── interviews.ts         # Logique de créneaux, fuseaux et détection de chevauchements
│   ├── jwt.ts                # Signature et vérification JWT HS256 (jose)
│   ├── prisma.ts             # Singleton PrismaClient
│   ├── retention.ts          # Calcul et purge RGPD des données expirées
│   ├── scoring.ts            # Moteur de notation déterministe pur (QCM + sous-scores + suggestions)
│   ├── security.ts           # Protection CSRF (verifyOrigin) et Rate Limiting PostgreSQL
│   ├── tenant.ts             # Couche d'isolation multi-tenant forAgency(session) (Règle R1)
│   └── tokens.ts             # Génération de jetons 32 octets et empreintes SHA-256 (Règle R6)
├── prisma/                   # Schéma Prisma (schema.prisma) et script d'amorçage (seed.ts)
├── scripts/                  # Scripts de tests d'intégration (test-step2 à test-step13-exports) et seed-pilot.ts
├── middleware.ts             # Garde de routage Edge par rôle et vérification JWT
├── next.config.ts            # Configuration Next.js (reactStrictMode: true)
└── package.json              # Dépendances figées et scripts npm
```

---

## 2. Manuel de Déploiement et d'Exploitation (Runbook)

### 2.1 Installation en local
Prérequis : **Node.js 20+** (recommandé : 20 LTS ou 22 LTS), **npm**, accès à une base **PostgreSQL** (branche `dev` Neon).

```bash
# 1. Cloner le dépôt
git clone https://github.com/Syllayoussoufdev/gestion_recrutement.git
cd gestion_recrutement

# 2. Installer les dépendances (exécute automatiquement postinstall: prisma generate)
npm install

# 3. Configurer les variables d'environnement locales
cp .env.example .env.local
# -> Éditer .env.local avec vos identifiants Neon (dev), JWT_SECRET, Cloudinary et Resend

# 4. Appliquer le schéma en base de développement
npx prisma db push
# (ou npx prisma migrate dev si de nouvelles migrations sont créées)

# 5. Amorcer les données fictives de développement (2 cabinets : Stratos Conseil & Cabinet Démo)
npm run db:seed

# 6. Vérifier le typage TypeScript
npm run typecheck

# 7. Lancer le serveur de développement (http://localhost:3000)
npm run dev
```

### 2.2 Variables d'environnement
Toutes les variables requises sont documentées dans `.env.example` (aucune valeur réelle ne doit être versionnée) :

| Variable | Obligatoire | Description |
| :--- | :---: | :--- |
| `DATABASE_URL` | Oui | URL PostgreSQL poolée (Neon `-pooler`, avec `?sslmode=require`) utilisée au runtime |
| `DIRECT_URL` | Oui | URL PostgreSQL directe (Neon sans pooler) utilisée par Prisma pour les migrations |
| `JWT_SECRET` | Oui | Clé secrète de signature HS256 (chaîne aléatoire de 64 caractères minimum : `openssl rand -base64 64`) |
| `CLOUDINARY_CLOUD_NAME` | Oui | Nom du cloud Cloudinary pour le stockage privé des CV et pièces jointes |
| `CLOUDINARY_API_KEY` | Oui | Clé API Cloudinary (signatures serveur uniquement) |
| `CLOUDINARY_API_SECRET` | Oui | Secret API Cloudinary (signatures d'upload et liens signés 10 min) |
| `RESEND_API_KEY` | Oui | Clé API Resend pour l'envoi des e-mails transactionnels |
| `RESEND_FROM_EMAIL` | Oui | Adresse d'expéditeur vérifiée sur Resend (ex. `noreply@stratosconseil.fr`) |
| `NEXT_PUBLIC_APP_URL` | Oui | URL publique canonique de l'application (`http://localhost:3000` en local ; `https://stratosco.syllayoussouf.com` en prod) |

### 2.3 Procédure de mise en production (CI/CD)
- **Hébergeur applicatif :** Vercel (connecté directement au dépôt GitHub `Syllayoussoufdev/gestion_recrutement`, branche `main`).
- **Build automatisé :**
  - `postinstall` : `prisma generate`
  - `build` : `prisma generate && next build`
- **Étapes de déploiement :**
  1. Créer une branche PostgreSQL dédiée `main` (production) sur **Neon Serverless**, distincte de `dev`.
  2. Appliquer le schéma sur la base de production de manière contrôlée (`npx prisma migrate deploy` ou `npx prisma db push` ciblé).
  3. Renseigner les 9 variables d'environnement dans **Vercel → Project Settings → Environment Variables** (environnement *Production*), avec `NEXT_PUBLIC_APP_URL="https://stratosco.syllayoussouf.com"`.
  4. Déclencher le déploiement via un `git push origin main` (ou *Redeploy* dans Vercel).
  5. **Connexion du domaine final :** dans la zone DNS active (Cloudflare), ajouter un enregistrement `CNAME` pointant le sous-domaine cible vers `cname.vercel-dns.com` en mode **DNS Only (nuage gris)** afin de permettre à Vercel de valider le domaine et d'émettre automatiquement le certificat SSL Let's Encrypt.

### 2.4 Sauvegardes et consultation des logs
- **Sauvegardes base de données :**
  - Neon offre une restauration ponctuelle (*Point-in-Time Recovery*) limitée selon le plan. Il est recommandé de planifier une sauvegarde logique hebdomadaire via `pg_dump "$DIRECT_URL" -Fc -f backup_$(date +%F).dump` stockée hors-site de manière chiffrée.
- **Consultation des logs :**
  - **Logs applicatifs & erreurs serveur :** Tableau de bord **Vercel → Deployments → Logs (Runtime Logs & Build Logs)**.
  - **Journal d'audit métier & sécurité :** Accessible directement dans l'application via `/admin/journal` (table `AuditLog`) pour consulter les ouvertures de CV, exports Excel/PDF/CSV, purges RGPD, changements de rôles et réouvertures de tests.

---

## 3. Documentation Fonctionnelle et API

### 3.1 Règles métier structurantes
1. **Isolation multi-tenant stricte (R1) :** Toute requête sur les 21 modèles « cabinet » passe par `forAgency(session)` (`lib/tenant.ts`), qui injecte `agencyId` et retourne systématiquement `HTTP 404` si une ressource appartient à un autre cabinet.
2. **Zéro rejet automatique (R2) :** Le système ne passe jamais une candidature au statut `REJECTED` de son propre chef. Seul un humain (consultant) peut rejeter un profil en sélectionnant un motif.
3. **Notation déterministe et explicable (R3) :** Aucune IA de notation. `MCQ_SINGLE` attribue 100 % des points si exact ; `MCQ_MULTI` calcule `max(0, (bonnes - mauvaises) / totalBonnes) * points` ; les questions texte sont notées manuellement. Le moteur génère uniquement une suggestion (`RECOMMEND_VALIDATE`, `TO_REVIEW`, `BELOW_THRESHOLD`).
4. **Documents privés (R4) :** Les CV et pièces jointes sont téléversés sur Cloudinary en mode `authenticated` (jamais d'URL publique en base). La consultation génère une URL signée valable 10 minutes et crée une trace dans `AuditLog`.
5. **Pipeline de recrutement (13 statuts) :** `IDENTIFIED` → `CONTACTED` → `ASSESSMENT_SENT` → `ASSESSMENT_DONE` → `VALIDATED` → `RH_INTERVIEW` → `PRESENTED` → `INTERVIEW_REQUESTED` → `INTERVIEW_SCHEDULED` → `CLIENT_INTERVIEW` → `OFFER` → `PLACED` (ou `REJECTED`). Le passage à `PRESENTED` exige `VALIDATED` (sauf dérogation motivée enregistrée).
6. **Consentement & anonymisation shortlist :** Aucun candidat ne peut être envoyé dans une shortlist sans consentement `GRANTED`. Si `anonymizeUntilInterest` est actif sur le cabinet, les coordonnées du candidat restent masquées jusqu'à manifestation d'intérêt du client.
7. **Prise de rendez-vous & fuseaux :** Stockage strict en UTC, affichage dans le fuseau du cabinet, détection des chevauchements horaires pour un même candidat et génération de fichiers `.ics` à UID stable.
8. **Sécurité des sessions & jetons (R5 / R6) :** Cookie JWT `HttpOnly`, `Secure`, `SameSite=Lax` vérifié contre `User.tokenVersion` en base ; protection CSRF (`verifyOrigin`) ; rate limiting persistant en base ; jetons d'invitation, de test et de rendez-vous générés sur 32 octets aléatoires et stockés uniquement sous forme d'empreinte SHA-256.

### 3.2 Documentation des API REST (59 endpoints)

#### A. Authentification & Public
| Méthodes | Endpoint | Paramètres / Payload attendus | Réponse principale |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | `{ email, password }` | `200` + cookie session JWT (`401` générique, `429` si rate-limité) |
| `POST` | `/api/auth/logout` | Aucun (cookie session) | `200` + suppression du cookie |
| `GET` | `/api/auth/me` | Cookie session | `200` `{ user, agency }` |
| `POST` | `/api/auth/accept-invite` | `{ token, password, firstName, lastName }` | `201` Création/activation du compte |
| `GET` | `/api/public/branding` | Query `?slug=<agencySlug>` (optionnel) | `200` Identité visuelle du cabinet (nom, logo, `brandKey`) |
| `GET` | `/api/public/test/[token]` | Param `token` (32 octets) | `200` Infos test, consignes, questions (sans réponses) |
| `POST` | `/api/public/test/[token]/start` | `{ consentAccepted: true }` | `200` Démarre le minuteur serveur (`startedAt`, `consentAt`) |
| `POST` | `/api/public/test/[token]/save` | `{ answers: [...] }` | `200` Sauvegarde automatique des réponses en cours |
| `POST` | `/api/public/test/[token]/submit` | `{ answers: [...] }` | `200` Clôture, calcul auto QCM, passage à `ASSESSMENT_DONE` |
| `GET` | `/api/public/rdv/[token]` | Param `token` (32 octets) | `200` Détails proposition & créneaux disponibles |
| `POST` | `/api/public/rdv/[token]/choose` | `{ slotId }` | `200` Confirme l'entretien, vérifie conflits, passe à `INTERVIEW_SCHEDULED` |

#### B. Administration Cabinet (`/api/admin/*` — `AGENCY_ADMIN` & `CONSULTANT`)
| Méthodes | Endpoint | Paramètres / Payload attendus | Réponse principale |
| :--- | :--- | :--- | :--- |
| `GET, POST` | `/api/admin/entreprises` | Query filtres / Body fiche entreprise | Liste paginée / Création entreprise |
| `GET, PUT, PATCH` | `/api/admin/entreprises/[id]` | Param `id` / Body mise à jour ou archivage | Détail / Entreprise mise à jour (`404` si autre cabinet) |
| `GET, POST` | `/api/admin/offres` | Query filtres / Body offre d'emploi | Liste / Création offre |
| `GET, PUT, PATCH` | `/api/admin/offres/[id]` | Param `id` / Body mise à jour | Détail / Offre mise à jour |
| `PATCH` | `/api/admin/offres/[id]/status` | `{ status: DRAFT \| OPEN \| CLOSED }` | Offre avec statut mis à jour |
| `POST` | `/api/admin/offres/[id]/applications` | `{ candidateId }` | Associe un candidat à l'offre (`IDENTIFIED`) |
| `POST` | `/api/admin/offres/[id]/assessment` | `{ assessmentId }` | Associe une évaluation à l'offre |
| `GET` | `/api/admin/offres/[id]/pipeline` | Param `id` | Candidatures groupées par colonnes Kanban (13 statuts) |
| `GET` | `/api/admin/offres/[id]/evalues` | Param `id`, filtres tri/score | Tableau des candidats évalués avec sous-scores et suggestions |
| `GET` | `/api/admin/offres/[id]/export` | Query `?format=excel\|pdf\|csv` | Fichier binaire téléchargeable (journalisé en `AuditLog`) |
| `GET, POST` | `/api/admin/offres/[id]/shortlists` | Param `id` / `{ title, message }` | Liste / Création d'une shortlist brouillon |
| `GET, POST` | `/api/admin/candidats` | Query recherche / Body candidat | Liste / Création candidat |
| `GET, PUT, PATCH` | `/api/admin/candidats/[id]` | Param `id` / Body mise à jour ou archivage | Fiche candidat complète / Mise à jour |
| `POST` | `/api/admin/candidats/[id]/documents` | `{ label, publicId, resourceType, mimeType, sizeBytes }` | Enregistre les métadonnées d'un document privé |
| `POST` | `/api/admin/candidats/[id]/notes` | `{ content, tag }` | Ajoute une note interne ou feedback |
| `GET` | `/api/admin/candidats/export` | Query `?format=excel\|pdf\|csv` | Export multi-formats du vivier candidats (audité) |
| `POST` | `/api/admin/cloudinary/signature` | `{ folder, resourceType }` | Signature serveur temporaire pour upload privé Cloudinary |
| `DELETE` | `/api/admin/documents/[id]` | Param `id` | Supprime la ligne en base ET le fichier sur Cloudinary |
| `DELETE` | `/api/admin/applications/[id]` | Param `id` | Retire une candidature |
| `PATCH` | `/api/admin/applications/[id]/status` | `{ status, reason?, overrideReason? }` | Transition de statut + entrée `ApplicationHistory` |
| `GET` | `/api/admin/applications/[id]/history` | Param `id` | Historique chronologique des transitions |
| `GET` | `/api/admin/applications/[id]/assessment` | Param `id` | Tentatives et réponses d'évaluation du candidat |
| `POST` | `/api/admin/applications/[id]/send-test` | `{ expiresInDays? }` | Génère jeton haché, envoie le test, passe à `ASSESSMENT_SENT` |
| `POST` | `/api/admin/applications/[id]/proposals` | `{ mode, locationOrLink, message, slots[] }` | Propose 1 à 5 créneaux d'entretien au candidat |
| `GET, POST` | `/api/admin/assessments` | Query / Body évaluation + questions | Liste / Création d'un questionnaire d'évaluation |
| `GET, PUT` | `/api/admin/assessments/[id]` | Param `id` / Body édition | Détail / Mise à jour d'une évaluation |
| `PATCH` | `/api/admin/attempts/[id]/grade` | `{ grades: [{ answerId, manualPoints, comment }] }` | Notation manuelle questions texte + recalcul suggestion |
| `GET, PATCH, DELETE` | `/api/admin/shortlists/[id]` | Param `id` / Body édition | Détail, mise à jour ou suppression d'une shortlist |
| `POST` | `/api/admin/shortlists/[id]/items` | `{ applicationId, summary, showTestResult, showSubscores, cvShared }` | Ajoute un candidat validé à la shortlist |
| `PATCH, DELETE` | `/api/admin/shortlists/[id]/items/[itemId]` | Body consentement ou options / Suppression | Met à jour les options/consentement ou retire le candidat |
| `POST` | `/api/admin/shortlists/[id]/send` | Param `id` | Envoie la shortlist au client (vérifie consentement `GRANTED`) |
| `GET` | `/api/admin/rendez-vous` | Query filtres statut/date | Agenda complet des entretiens du cabinet |
| `GET, PATCH` | `/api/admin/interviews/[id]` | `{ status, resultNote?, cancelReason? }` | Détail ou enregistrement résultat/annulation d'entretien |
| `GET` | `/api/admin/interviews/[id]/ics` | Param `id` | Téléchargement du fichier calendrier `.ics` |
| `GET` | `/api/admin/rapports/pilote/export` | Query `?format=excel\|pdf` | Rapport exécutif KPIs pilote PRD V2 §13 (audité) |
| `GET` | `/api/admin/journal` | Query filtres action/date | Consultation du journal d'audit du cabinet |
| `GET, PATCH` | `/api/admin/parametres` | Body réglages cabinet (`AGENCY_ADMIN`) | Lecture / Mise à jour branding, fuseau, anonymisation, rétention |
| `POST` | `/api/admin/retention/purge` | `{ confirm: true }` (`AGENCY_ADMIN`) | Purge RGPD contrôlée des dossiers hors durée de conservation |

#### C. Documents signés, Portail Client & Portail Candidat
| Méthodes | Endpoint | Rôles autorisés | Réponse principale |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/documents/[id]/url` | `AGENCY_ADMIN`, `CONSULTANT`, `CLIENT` (si `cvShared`), `CANDIDAT` (ses docs) | URL signée Cloudinary (valable 10 min) + entrée `AuditLog` |
| `GET` | `/api/client/offres` | `CLIENT` | Offres rattachées à son entreprise uniquement |
| `GET` | `/api/client/offres/[id]/shortlists` | `CLIENT` | Shortlists envoyées pour son offre (anonymisées selon réglage) |
| `POST` | `/api/client/shortlists/items/[id]/decision` | `CLIENT` | Enregistre `INTERESTED`, `NOT_FOR_THIS_ROLE` ou `NEEDS_INFO` + motif |
| `POST` | `/api/client/applications/[id]/proposals` | `CLIENT` | Propose des créneaux d'entretien pour un candidat retenu |
| `GET` | `/api/client/rendez-vous` | `CLIENT` | Entretiens planifiés pour son entreprise |
| `POST` | `/api/client/interviews/[id]/cancel` | `CLIENT` | Annule un entretien avec motif |
| `GET` | `/api/client/interviews/[id]/ics` | `CLIENT` | Téléchargement `.ics` de l'entretien |
| `GET` | `/api/candidat/rendez-vous` | `CANDIDAT` | Ses entretiens et propositions en attente |
| `GET` | `/api/candidat/interviews/[id]/ics` | `CANDIDAT` | Téléchargement `.ics` de son entretien |

### 3.3 Rôles et permissions

| Rôle | Espaces accessibles | Permissions principales | Restrictions strictes |
| :--- | :--- | :--- | :--- |
| **`PLATFORM_ADMIN`** | `/platform` | Création, suspension et réactivation des cabinets (`Agency`), invitation du premier `AGENCY_ADMIN`. | **Aucun accès** aux données candidats, CV, offres ou notes des cabinets. |
| **`AGENCY_ADMIN`** | `/admin/*` | Tous les droits `CONSULTANT` + réglages du cabinet (`/admin/parametres`), branding, gestion utilisateurs, purge RGPD (`/api/admin/retention/purge`), journal d'audit. | Strictement borné à son `agencyId` (404 sur tout autre cabinet). |
| **`CONSULTANT`** | `/admin/*` | Gestion complète entreprises, offres, candidats, documents, pipeline Kanban, évaluations, notation manuelle, shortlists, rendez-vous et exports. | Ne modifie pas les réglages globaux du cabinet ni la purge RGPD. Borné à son `agencyId`. |
| **`CLIENT`** | `/client/*` | Consultation de **ses** offres, examen des shortlists envoyées, téléchargement CV si autorisé (`cvShared`), prise de décision, proposition/annulation de RDV. | Ne voit ni les autres entreprises, ni les candidats non présentés, ni les notes internes du cabinet. |
| **`CANDIDAT`** | `/candidat/*` | Suivi de ses candidatures (libellés dédiés), gestion de ses consentements, documents personnels, évaluations et rendez-vous. | Accès strict à ses propres dossiers uniquement. |
| **Visiteur / Jeton** | `/login`, `/invite/[t]`, `/test/[t]`, `/rdv/[t]` | Connexion, activation de compte, passage d'un test assigné ou choix d'un créneau via lien secret. | Aucun accès aux espaces protégés sans authentification ou jeton valide non expiré. |

---

## 4. Journal des Modifications (CHANGELOG) & Roadmap

### 4.1 Historique des versions

#### `v0.1.0` — 06/12/2026 (Livraison initiale complète V2)
- **Socle multi-tenant & sécurité :** Modèles Prisma V2 (23 tables), isolation `forAgency(session)`, authentification JWT `jose` + `tokenVersion`, protection CSRF (`verifyOrigin`), rate limiting persistant en PostgreSQL.
- **Identité graphique en marque blanche :** Branding personnalisable par cabinet (`brandKey`, logo, fuseau horaire, page `/login` dynamique).
- **Gestion métier complète :** CRUD entreprises, contacts, offres d'emploi et candidats ; stockage privé Cloudinary (`authenticated`) avec liens signés 10 min.
- **Pipeline Kanban & traçabilité :** 13 statuts du PRD V2, transitions sécurisées, historique `ApplicationHistory`, règle R2 (zéro rejet automatique).
- **Module Évaluations :** Constructeur de tests (4 types de questions), moteur de notation déterministe (`lib/scoring.ts`), portail candidat `/test/[token]` avec consentement horodaté, minuteur serveur et autosave, interface de notation manuelle.
- **Shortlists & Portail Client :** Constitution de dossiers, consentement candidat obligatoire, anonymisation configurable, portail décisionnel `/client`.
- **Rendez-vous & Agenda :** Propositions de créneaux UTC, choix candidat `/rdv/[token]`, détection de conflits horaires, export `.ics` et vue agenda `/admin/rendez-vous`.
- **Conformité RGPD & Audit :** Journal `/admin/journal`, purge de rétention contrôlée, seed pilote multi-cabinets (`scripts/seed-pilot.ts`), KPIs PRD V2 §13 sur le tableau de bord.
- **Exports multi-formats :** Génération de rapports Excel (`.xlsx`), PDF (`.pdf`) et CSV (`.csv`) pour candidats, pipelines d'offres et rapport exécutif pilote, tracés dans le journal d'audit.
- **Préparation CI/CD Vercel :** Ajout des scripts `postinstall` et `build` avec `prisma generate` et validation complète du build de production (47 routes).

### 4.2 Dettes techniques et points d'attention
1. **En-têtes de sécurité HTTP (CSP) :** `next.config.ts` ne définit pas encore d'en-têtes `Content-Security-Policy`, `X-Frame-Options` et `Strict-Transport-Security` explicites. À ajouter avant l'ouverture à grande échelle.
2. **Rappels automatiques d'entretiens (24h / 2h) :** Le champ `Interview.reminderSentAt` est prêt en base, mais l'exécution planifiée (Vercel Cron ou service externe) reste à activer selon le plan Vercel retenu.
3. **Configuration Prisma 7 :** Un avertissement indique que la clé `package.json#prisma` sera dépréciée dans Prisma 7 (migration future vers `prisma.config.ts`).
4. **Conformité juridique (Porte G3) :** Avant d'importer de vraies données candidats en production, faire valider par un juriste les mentions d'information, la politique de confidentialité et les durées de conservation (art. RGPD / loi ivoirienne n°2013-450 relative à la protection des données à caractère personnel).
5. **Suivi du domaine de production :** Vérifier la validité continue du certificat SSL Let's Encrypt et de l'enregistrement DNS `CNAME` sur Cloudflare (mode *DNS Only*) pour `https://stratosco.syllayoussouf.com/`.

### 4.3 Évolutions prévues (v2 / v3)
- **Défense en profondeur :** Activation du *Row-Level Security* (RLS) natif sur PostgreSQL en complément de `forAgency(session)`.
- **Automatisation des rappels :** Job planifié d'envoi automatique des rappels d'entretien (24h et 2h avant) et relances de tests non commencés, avec journalisation dans une table dédiée `NotificationLog`.
- **Connecteurs calendriers :** Synchronisation bidirectionnelle optionnelle Google Calendar / Microsoft Outlook.
- **Assistant IA (V3/V4 — hors notation) :** Aide à la rédaction d'offres ou de synthèses de shortlists (avec validation humaine systématique, dans le respect permanent des règles R2 et R3).
- **Portail Super-Admin étendu :** Tableau de bord de facturation/abonnements multi-cabinets et statistiques agrégées anonymisées.

---

## 5. Coffre-fort des Accès (Modèle Sécurisé)

> **AVERTISSEMENT DE SÉCURITÉ STRICT :**
> Les identifiants réels, mots de passe, clés API (`JWT_SECRET`, `DATABASE_URL`, `CLOUDINARY_API_SECRET`, `RESEND_API_KEY`) et jetons d'accès **ne doivent jamais être stockés dans ce document, dans le code source, ni versionnés sur Git**. Ils doivent être transmis séparément via un canal sécurisé.

### 5.1 Inventaire des services tiers

| Service / Fournisseur | Rôle dans le projet | Compte / Ressource associée | Statut |
| :--- | :--- | :--- | :--- |
| **GitHub** | Hébergement du code source & déclencheur CI/CD | `Syllayoussoufdev/gestion_recrutement` | Actif |
| **Vercel** | Hébergement applicatif Next.js & certificats SSL | Projet lié à la branche `main` | Préparé |
| **Neon Serverless** | Base de données PostgreSQL managée (`dev` & `main`) | Branches séparées dev / prod | Actif (dev) |
| **Cloudinary** | Stockage privé (`authenticated`) des CV et documents | Cloud dédié + signatures serveur | Actif |
| **Resend** | Envoi d'e-mails transactionnels (invitations, tests, RDV) | Domaine expéditeur à vérifier en prod | Configuré |
| **Whinihost / Cloudflare** | Registraire & gestion de la zone DNS | Sous-domaine `https://stratosco.syllayoussouf.com/` | Configuré |
| **Passerelle de paiement** | *Non applicable* (aucun paiement en ligne dans le périmètre actuel) | — | Non applicable |

### 5.2 Protocole de gestion des identifiants
1. **Gestionnaire de mots de passe :** Stocker l'ensemble des accès (Vercel, Neon, Cloudinary, Resend, Cloudflare, comptes `PLATFORM_ADMIN` et `AGENCY_ADMIN`) dans un coffre chiffré (**Bitwarden** ou **1Password**) avec authentification à deux facteurs (2FA) activée sur chaque service.
2. **Séparation stricte des environnements :** Ne jamais réutiliser le `JWT_SECRET` ni la base de données de développement en production.
3. **Remise sécurisée :** Les secrets de production initiaux sont remis au client par fichier chiffré séparé ou partage temporaire à usage unique, puis immédiatement tournés par l'administrateur si nécessaire.

---

## 6. Recommandations Stratégiques, Exploitation & Maintenance (Volet Client)

### 6.1 Communication digitale & Acquisition : rendre la plateforme rentable
Disposer d'une plateforme de recrutement moderne, sécurisée et en marque blanche constitue un véritable avantage concurrentiel pour **Stratos Conseil**. Toutefois, **un outil digital — aussi performant soit-il — ne génère ni mandats clients ni candidatures qualifiées s'il reste invisible**.

Dans le secteur du recrutement et du conseil RH, la croissance repose sur un double flux qu'il faut alimenter en continu :
- **Côté Entreprises (B2B) :** démontrer votre professionnalisme, votre rigueur de présélection (tests techniques, shortlists qualifiées, portail client dédié) pour convaincre les DRH et dirigeants de vous confier leurs recrutements.
- **Côté Candidats (B2C) :** entretenir un vivier vivant et réactif en valorisant l'expérience candidat (transparence du suivi, respect des données, prise de rendez-vous fluide).

Une présence active et structurée sur **LinkedIn** (canal prioritaire B2B et cadres), **Facebook** et **WhatsApp Business** est indispensable pour diriger ce trafic qualifié vers votre cabinet.

### 6.2 Accompagnement en Stratégie Digitale (par Sylla Youssouf)
Pour transformer cet outil technique en véritable levier de chiffre d'affaires sur le marché ivoirien et sous-régional (UEMOA), vous avez la possibilité de confier l'accompagnement de votre stratégie de communication digitale à **Sylla Youssouf**.

**Bénéfices concrets pour votre cabinet de recrutement :**
- **Acquisition de nouvelles entreprises clientes :** mise en place de campagnes ciblées (LinkedIn, contenus d'expertise RH) mettant en avant votre portail client et vos évaluations techniques comme gages de fiabilité pour décrocher de nouveaux mandats de placement.
- **Génération régulière de demandes qualifiées :** création de tunnels simples (prises de contact dirigeants, dépôt de besoin RH, constitution de viviers métiers en tension) convertissant votre audience en rendez-vous commerciaux.
- **Construction d'une communauté engagée de talents :** animation éditoriale régulière (conseils d'entretien, décryptage des métiers porteurs en Côte d'Ivoire) pour réduire vos délais de sourcing et augmenter le taux de réponse aux tests.
- **Renforcement de la notoriété et de l'image de marque :** positionnement de Stratos Conseil comme un cabinet nouvelle génération, crédible aussi bien auprès des PME locales que des grands groupes et filiales internationales.

### 6.3 Bonnes pratiques SEO régulières (Référencement Naturel)
Même si l'application de gestion reste privée, votre écosystème digital public doit travailler votre visibilité sur Google sur le long terme :
1. **Fiche Google Business Profile (priorité immédiate) :** créer ou optimiser la fiche de Stratos Conseil (Abidjan, horaires, téléphone, lien vers le site vitrine/plateforme) et solliciter systématiquement des avis vérifiés après chaque placement réussi (clients et candidats).
2. **Contenus ciblés sur votre secteur :** publier régulièrement (1 à 2 fois par mois) des articles pratiques répondant aux recherches réelles des entreprises et candidats en Côte d'Ivoire (ex. : *« Comment recruter un développeur ou un comptable senior à Abidjan »*, *« Grille salariale par secteur »*, *« Préparer un test technique »*).
3. **Pages métiers & secteurs :** structurer votre présence vitrine autour de mots-clés géolocalisés (*cabinet de recrutement Abidjan*, *recrutement cadres Côte d'Ivoire*, *évaluation de candidats*).
4. **Suivi mensuel :** mesurer l'évolution des demandes entrantes et des mots-clés via Google Search Console pour ajuster les sujets les plus porteurs.

### 6.4 Maintenance technique annuelle
Une plateforme manipulant des données sensibles de candidats et d'entreprises nécessite un suivi technique rigoureux afin de rester disponible, rapide et protégée contre les failles de sécurité.

**Offre d'abonnement de maintenance annuelle avec Sylla Youssouf : `15 000 FCFA / an`**

Cet abonnement couvre :
- **Mises à jour de sécurité** critiques des dépendances (Next.js, Prisma, bibliothèques d'authentification et d'export).
- **Surveillance de la disponibilité** de la plateforme et vérification du bon fonctionnement du certificat SSL et du nom de domaine.
- **Petites corrections techniques** (ajustements mineurs d'affichage, correctifs de bugs non structurels).
- **Suivi de l'hébergement et des services cloud** (Vercel, Neon PostgreSQL, Cloudinary, Resend) et accompagnement en cas d'alerte de quota ou de renouvellement.

---
*Document généré sur la base réelle du dépôt `gestion_recrutement` (`stratos-conseil` v0.1.0) — 06/12/2026.*
