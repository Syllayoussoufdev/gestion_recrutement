import { randomUUID } from "node:crypto";
import {
  PrismaClient,
  ApplicationStatus,
  ConsentStatus,
  ClientDecision,
  QuestionType,
  ContractType,
  CandidateSource,
  InterviewMode,
  InterviewStatus,
  AttemptStatus,
  OfferStatus,
  ScoreSuggestion,
  Role,
} from "@prisma/client";
import { hashToken } from "../lib/tokens";

const prisma = new PrismaClient();

async function main() {
  console.log("=== Enrichissement des données fictives pour Stratos Conseil ===");

  const agency = await prisma.agency.findUnique({
    where: { slug: "stratos-conseil" },
  });

  if (!agency) {
    throw new Error("Agence stratos-conseil introuvable. Lancez d'abord `npm run db:seed`.");
  }

  const adminUser = await prisma.user.findFirst({
    where: { agencyId: agency.id, role: Role.AGENCY_ADMIN },
  });
  const consultantUser = await prisma.user.findFirst({
    where: { agencyId: agency.id, role: Role.CONSULTANT },
  });
  const authorId = adminUser?.id ?? consultantUser?.id;

  if (!authorId) {
    throw new Error("Aucun administrateur ou consultant trouvé pour Stratos Conseil.");
  }

  // 1. Entreprises clientes fictives supplémentaires
  const companiesSpec = [
    {
      name: "TechCorp Ivoire SA",
      sector: "Technologies & Services Numériques",
      siret: "10000000000014",
      city: "Abidjan - Plateau",
      website: "https://techcorp-ivoire.example",
      contact: { firstName: "Claire", lastName: "Bamba", position: "DRH", email: "claire.bamba@techcorp.test", phone: "+225 07 01 02 03 04" },
    },
    {
      name: "Ivoire Assurance Vie",
      sector: "Assurance & Prévoyance",
      siret: "10000000000022",
      city: "Abidjan - Cocody",
      website: "https://ivoire-assurance.example",
      contact: { firstName: "Moussa", lastName: "Sangaré", position: "Directeur des Opérations", email: "m.sangare@ivoire-assurance.test", phone: "+225 05 11 22 33 44" },
    },
    {
      name: "Banque Atlantique Digitale",
      sector: "Banque & FinTech",
      siret: "10000000000039",
      city: "Abidjan - Marcory",
      website: "https://bad-fintech.example",
      contact: { firstName: "Estelle", lastName: "Koffi", position: "Responsable Recrutement", email: "e.koffi@bad-fintech.test", phone: "+225 01 44 55 66 77" },
    },
    {
      name: "CacaoLogix Côte d'Ivoire",
      sector: "Logistique & Agro-export",
      siret: "10000000000047",
      city: "San-Pédro / Abidjan",
      website: "https://cacaologix.example",
      contact: { firstName: "Ibrahim", lastName: "Ouattara", position: "Directeur Supply Chain", email: "i.ouattara@cacaologix.test", phone: "+225 07 88 99 00 11" },
    },
  ];

  const companies: Record<string, { id: string; name: string }> = {};

  for (const spec of companiesSpec) {
    const comp = await prisma.company.upsert({
      where: { agencyId_siret: { agencyId: agency.id, siret: spec.siret } },
      update: { name: spec.name, sector: spec.sector, city: spec.city, website: spec.website },
      create: {
        agencyId: agency.id,
        name: spec.name,
        sector: spec.sector,
        siret: spec.siret,
        city: spec.city,
        website: spec.website,
      },
    });
    companies[spec.name] = { id: comp.id, name: comp.name };

    const existingContact = await prisma.companyContact.findFirst({
      where: { agencyId: agency.id, companyId: comp.id, email: spec.contact.email },
    });
    if (!existingContact) {
      await prisma.companyContact.create({
        data: {
          agencyId: agency.id,
          companyId: comp.id,
          firstName: spec.contact.firstName,
          lastName: spec.contact.lastName,
          position: spec.contact.position,
          email: spec.contact.email,
          phone: spec.contact.phone,
          isPrimary: true,
        },
      });
    }
  }
  console.log(`[1] ${Object.keys(companies).length} entreprises clientes prêtes.`);

  // 2. Évaluations techniques (Tests)
  let evalFullstack = await prisma.assessment.findFirst({
    where: { agencyId: agency.id, title: "Test Technique Full-Stack TypeScript & React" },
  });
  if (!evalFullstack) {
    evalFullstack = await prisma.assessment.create({
      data: {
        agencyId: agency.id,
        title: "Test Technique Full-Stack TypeScript & React",
        description: "Évaluation complète des fondamentaux TypeScript, React 19, Next.js et PostgreSQL.",
        instructions: "Répondez de manière claire et précise. Ce test dure 30 minutes et est sauvegardé automatiquement.",
        durationMinutes: 30,
        passPercent: 70,
        reviewPercent: 50,
        maxAttempts: 1,
        shuffleQuestions: false,
        shuffleOptions: false,
        isActive: true,
      },
    });
    await prisma.jobQuestion.createMany({
      data: [
        {
          agencyId: agency.id,
          assessmentId: evalFullstack.id,
          order: 1,
          type: QuestionType.MCQ_SINGLE,
          prompt: "Quelle propriété HTTP empêche l'accès à un cookie de session depuis JavaScript côté client ?",
          points: 5,
          skillTag: "Sécurité Web",
          options: [
            { id: "a", text: "HttpOnly", isCorrect: true },
            { id: "b", text: "SameSite=None", isCorrect: false },
            { id: "c", text: "Max-Age", isCorrect: false },
          ],
        },
        {
          agencyId: agency.id,
          assessmentId: evalFullstack.id,
          order: 2,
          type: QuestionType.MCQ_MULTI,
          prompt: "Quels avantages apportent les Server Components (RSC) dans Next.js App Router ?",
          points: 5,
          skillTag: "Next.js",
          options: [
            { id: "a", text: "Réduction du bundle JavaScript envoyé au navigateur", isCorrect: true },
            { id: "b", text: "Accès direct et sécurisé à la base de données côté serveur", isCorrect: true },
            { id: "c", text: "Utilisation directe de window.localStorage", isCorrect: false },
          ],
        },
        {
          agencyId: agency.id,
          assessmentId: evalFullstack.id,
          order: 3,
          type: QuestionType.LONG_TEXT,
          prompt: "Expliquez comment vous concevriez l'isolation multi-tenant dans une base PostgreSQL partagée.",
          points: 10,
          skillTag: "Architecture",
          rubric: "Attendre la mention de tenantId/agencyId indexé, couche d'accès centralisée et idéalement RLS PostgreSQL.",
        },
      ],
    });
  }

  let evalAssurance = await prisma.assessment.findFirst({
    where: { agencyId: agency.id, title: "Évaluation Gestion de Sinistres & Conformité CIMA" },
  });
  if (!evalAssurance) {
    evalAssurance = await prisma.assessment.create({
      data: {
        agencyId: agency.id,
        title: "Évaluation Gestion de Sinistres & Conformité CIMA",
        description: "Vérification des connaissances réglementaires CIMA, analyse de risques et relation client assurance.",
        instructions: "Durée conseillée : 25 minutes. Répondez selon les normes du code CIMA.",
        durationMinutes: 25,
        passPercent: 75,
        reviewPercent: 55,
        maxAttempts: 1,
        isActive: true,
      },
    });
    await prisma.jobQuestion.createMany({
      data: [
        {
          agencyId: agency.id,
          assessmentId: evalAssurance.id,
          order: 1,
          type: QuestionType.MCQ_SINGLE,
          prompt: "Quel organisme encadre la réglementation des assurances dans la zone UEMOA/CEMAC ?",
          points: 5,
          skillTag: "Réglementation CIMA",
          options: [
            { id: "a", text: "La CIMA (Conférence Interafricaine des Marchés d'Assurances)", isCorrect: true },
            { id: "b", text: "La BCEAO uniquement", isCorrect: false },
            { id: "c", text: "L'OHADA", isCorrect: false },
          ],
        },
        {
          agencyId: agency.id,
          assessmentId: evalAssurance.id,
          order: 2,
          type: QuestionType.SHORT_TEXT,
          prompt: "Citez deux pièces justificatives clés à vérifier avant indemnisation d'un sinistre automobile.",
          points: 5,
          skillTag: "Gestion Sinistres",
          rubric: "Attendre constat amiable / PV de police, attestation d'assurance valide, devis ou rapport d'expertise.",
        },
      ],
    });
  }
  console.log(`[2] 2 évaluations techniques prêtes.`);

  // 3. Offres d'emploi variées (OPEN, DRAFT, CLOSED)
  const offersSpec = [
    {
      companyName: "TechCorp Ivoire SA",
      title: "Ingénieur Full-Stack TypeScript (Fictif)",
      description: "Conception et évolution d'applications SaaS critiques sous Next.js 15, TypeScript et PostgreSQL.\n\n### Missions\n- Architecture API REST sécurisées\n- Interfaces modernes Tailwind CSS\n- Revues de code et mentoring",
      skills: ["TypeScript", "React", "Next.js", "PostgreSQL"],
      contractType: ContractType.CDI,
      location: "Abidjan (Hybride)",
      salaryMin: 1400000,
      salaryMax: 2100000,
      status: OfferStatus.OPEN,
      assessmentId: evalFullstack.id,
    },
    {
      companyName: "Ivoire Assurance Vie",
      title: "Responsable Indemnisation & Sinistres IARD",
      description: "Pilotage de l'équipe de gestionnaires sinistres, contrôle de la conformité CIMA et optimisation des délais d'indemnisation.",
      skills: ["Code CIMA", "Gestion Sinistres", "Management", "Excel"],
      contractType: ContractType.CDI,
      location: "Abidjan - Cocody",
      salaryMin: 1600000,
      salaryMax: 2300000,
      status: OfferStatus.OPEN,
      assessmentId: evalAssurance.id,
    },
    {
      companyName: "Banque Atlantique Digitale",
      title: "Product Manager Paiements Mobiles",
      description: "Définition de la feuille de route produit Mobile Money & cartes virtuelles, coordination équipes tech et conformité.",
      skills: ["Product Management", "Agile", "FinTech", "UX"],
      contractType: ContractType.CDI,
      location: "Abidjan - Marcory",
      salaryMin: 1800000,
      salaryMax: 2600000,
      status: OfferStatus.OPEN,
      assessmentId: null,
    },
    {
      companyName: "CacaoLogix Côte d'Ivoire",
      title: "Coordinateur Supply Chain & Export",
      description: "Suivi des flux portuaires, relation transitaires et optimisation des coûts logistiques.",
      skills: ["Supply Chain", "Transit", "SAP", "Anglais"],
      contractType: ContractType.CDD,
      location: "San-Pédro",
      salaryMin: 900000,
      salaryMax: 1300000,
      status: OfferStatus.DRAFT,
      assessmentId: null,
    },
    {
      companyName: "TechCorp Ivoire SA",
      title: "Analyste Cybersécurité Junior",
      description: "Surveillance SOC, audits applicatifs et sensibilisation des équipes internes.",
      skills: ["Cybersécurité", "Linux", "OWASP", "Réseau"],
      contractType: ContractType.STAGE,
      location: "Abidjan - Plateau",
      salaryMin: 350000,
      salaryMax: 500000,
      status: OfferStatus.CLOSED,
      assessmentId: null,
    },
  ];

  const offers: Record<string, { id: string; title: string }> = {};
  for (const spec of offersSpec) {
    let offer = await prisma.jobOffer.findFirst({
      where: { agencyId: agency.id, title: spec.title },
    });
    if (!offer) {
      offer = await prisma.jobOffer.create({
        data: {
          agencyId: agency.id,
          companyId: companies[spec.companyName].id,
          title: spec.title,
          description: spec.description,
          skills: spec.skills,
          contractType: spec.contractType,
          location: spec.location,
          salaryMin: spec.salaryMin,
          salaryMax: spec.salaryMax,
          status: spec.status,
          assessmentId: spec.assessmentId,
        },
      });
    } else if (spec.assessmentId && !offer.assessmentId) {
      offer = await prisma.jobOffer.update({
        where: { id: offer.id },
        data: { assessmentId: spec.assessmentId },
      });
    }
    offers[spec.title] = { id: offer.id, title: offer.title };
  }
  console.log(`[3] ${Object.keys(offers).length} offres d'emploi prêtes.`);

  // 4. Vivier de 9 candidats fictifs réalistes
  const candidatesSpec = [
    {
      firstName: "Jean", lastName: "Dupont", email: "jean.dupont@candidat.test",
      phone: "+225 07 10 20 30 40", currentTitle: "Développeur Full-Stack Senior",
      skills: ["TypeScript", "React", "Next.js", "PostgreSQL"], source: CandidateSource.LINKEDIN,
      offerTitle: "Ingénieur Full-Stack TypeScript (Fictif)", status: ApplicationStatus.INTERVIEW_SCHEDULED,
      score: 88, suggestion: ScoreSuggestion.RECOMMEND_VALIDATE,
    },
    {
      firstName: "Aïcha", lastName: "Touré", email: "aicha.toure@demo-stratos.test",
      phone: "+225 05 22 33 44 55", currentTitle: "Ingénieure Logiciel React / Node",
      skills: ["TypeScript", "React", "Next.js", "Docker"], source: CandidateSource.NETWORK,
      offerTitle: "Ingénieur Full-Stack TypeScript (Fictif)", status: ApplicationStatus.VALIDATED,
      score: 92, suggestion: ScoreSuggestion.RECOMMEND_VALIDATE,
    },
    {
      firstName: "Koffi", lastName: "N'Guessan", email: "koffi.nguessan@demo-stratos.test",
      phone: "+225 01 33 44 55 66", currentTitle: "Développeur Backend TypeScript",
      skills: ["TypeScript", "PostgreSQL", "Prisma", "Node.js"], source: CandidateSource.LINKEDIN,
      offerTitle: "Ingénieur Full-Stack TypeScript (Fictif)", status: ApplicationStatus.PRESENTED,
      score: 79, suggestion: ScoreSuggestion.RECOMMEND_VALIDATE,
    },
    {
      firstName: "Mariam", lastName: "Coulibaly", email: "mariam.coulibaly@demo-stratos.test",
      phone: "+225 07 44 55 66 77", currentTitle: "Développeuse Front-End Confirmée",
      skills: ["React", "TypeScript", "Tailwind CSS"], source: CandidateSource.JOB_BOARD,
      offerTitle: "Ingénieur Full-Stack TypeScript (Fictif)", status: ApplicationStatus.ASSESSMENT_DONE,
      score: 64, suggestion: ScoreSuggestion.TO_REVIEW,
    },
    {
      firstName: "Yao", lastName: "Kouadio", email: "yao.kouadio@demo-stratos.test",
      phone: "+225 05 55 66 77 88", currentTitle: "Lead Developer Full-Stack",
      skills: ["TypeScript", "Next.js", "PostgreSQL", "AWS"], source: CandidateSource.LINKEDIN,
      offerTitle: "Ingénieur Full-Stack TypeScript (Fictif)", status: ApplicationStatus.PLACED,
      score: 95, suggestion: ScoreSuggestion.RECOMMEND_VALIDATE,
    },
    {
      firstName: "Bintou", lastName: "Koné", email: "bintou.kone@demo-stratos.test",
      phone: "+225 07 66 77 88 99", currentTitle: "Développeuse Web Junior",
      skills: ["JavaScript", "React", "CSS"], source: CandidateSource.SPONTANEOUS,
      offerTitle: "Ingénieur Full-Stack TypeScript (Fictif)", status: ApplicationStatus.CONTACTED,
      score: null, suggestion: null,
    },
    {
      firstName: "Serge", lastName: "Aka", email: "serge.aka@demo-stratos.test",
      phone: "+225 01 77 88 99 00", currentTitle: "Chef de Service Sinistres IARD",
      skills: ["Code CIMA", "Gestion Sinistres", "Management", "Audit"], source: CandidateSource.NETWORK,
      offerTitle: "Responsable Indemnisation & Sinistres IARD", status: ApplicationStatus.RH_INTERVIEW,
      score: 85, suggestion: ScoreSuggestion.RECOMMEND_VALIDATE,
    },
    {
      firstName: "Nadine", lastName: "Yapi", email: "nadine.yapi@demo-stratos.test",
      phone: "+225 07 88 99 00 22", currentTitle: "Gestionnaire Sinistres Senior",
      skills: ["Code CIMA", "Gestion Sinistres", "Excel"], source: CandidateSource.LINKEDIN,
      offerTitle: "Responsable Indemnisation & Sinistres IARD", status: ApplicationStatus.ASSESSMENT_SENT,
      score: null, suggestion: null,
    },
    {
      firstName: "Cédric", lastName: "Gnahoré", email: "cedric.gnahore@demo-stratos.test",
      phone: "+225 05 99 00 11 33", currentTitle: "Product Owner FinTech",
      skills: ["Product Management", "Agile", "FinTech", "Mobile Money"], source: CandidateSource.LINKEDIN,
      offerTitle: "Product Manager Paiements Mobiles", status: ApplicationStatus.IDENTIFIED,
      score: null, suggestion: null,
    },
  ];

  const appByEmail: Record<string, { applicationId: string; candidateId: string; offerId: string }> = {};
  const now = new Date();

  for (const spec of candidatesSpec) {
    const candidate = await prisma.candidate.upsert({
      where: { agencyId_email: { agencyId: agency.id, email: spec.email } },
      update: {
        firstName: spec.firstName,
        lastName: spec.lastName,
        phone: spec.phone,
        currentTitle: spec.currentTitle,
        skills: spec.skills,
        source: spec.source,
      },
      create: {
        agencyId: agency.id,
        firstName: spec.firstName,
        lastName: spec.lastName,
        email: spec.email,
        phone: spec.phone,
        currentTitle: spec.currentTitle,
        skills: spec.skills,
        source: spec.source,
        availableFrom: new Date(now.getTime() + 14 * 86400000),
      },
    });

    const offer = offers[spec.offerTitle];
    let application = await prisma.application.findUnique({
      where: { candidateId_jobOfferId: { candidateId: candidate.id, jobOfferId: offer.id } },
    });

    if (!application) {
      application = await prisma.application.create({
        data: {
          agencyId: agency.id,
          candidateId: candidate.id,
          jobOfferId: offer.id,
          status: spec.status,
        },
      });
      await prisma.applicationHistory.create({
        data: {
          agencyId: agency.id,
          applicationId: application.id,
          fromStatus: ApplicationStatus.IDENTIFIED,
          toStatus: spec.status,
          changedByUserId: authorId,
          note: "Positionnement initial (données fictives de démonstration)",
        },
      });
    } else if (application.status === ApplicationStatus.IDENTIFIED && spec.status !== ApplicationStatus.IDENTIFIED) {
      application = await prisma.application.update({
        where: { id: application.id },
        data: { status: spec.status },
      });
    }

    appByEmail[spec.email] = {
      applicationId: application.id,
      candidateId: candidate.id,
      offerId: offer.id,
    };

    // Note interne pour enrichir la fiche candidat
    const existingNote = await prisma.note.findFirst({
      where: { agencyId: agency.id, candidateId: candidate.id },
    });
    if (!existingNote) {
      await prisma.note.create({
        data: {
          agencyId: agency.id,
          candidateId: candidate.id,
          authorId,
          tag: "INTERNAL",
          content: `Profil ${spec.currentTitle} sourcé via ${spec.source}. Très bonne adéquation avec les attentes du poste ${spec.offerTitle}.`,
        },
      });
    }

    // Tentative d'évaluation si score défini
    if (spec.score !== null && spec.suggestion) {
      const targetAssessmentId =
        spec.offerTitle === "Responsable Indemnisation & Sinistres IARD"
          ? evalAssurance.id
          : evalFullstack.id;

      const existingAttempt = await prisma.assessmentAttempt.findFirst({
        where: { agencyId: agency.id, applicationId: application.id },
      });

      if (!existingAttempt) {
        const startedAt = new Date(now.getTime() - 4 * 86400000);
        const submittedAt = new Date(startedAt.getTime() + 22 * 60000);
        await prisma.assessmentAttempt.create({
          data: {
            agencyId: agency.id,
            assessmentId: targetAssessmentId,
            applicationId: application.id,
            candidateId: candidate.id,
            tokenHash: hashToken(`demo-stratos-${randomUUID()}`),
            expiresAt: new Date(now.getTime() + 7 * 86400000),
            status: AttemptStatus.GRADED,
            consentAt: startedAt,
            startedAt,
            submittedAt,
            autoPoints: Math.round((spec.score / 100) * 10),
            manualPoints: Math.round((spec.score / 100) * 10),
            maxPoints: 20,
            percent: spec.score,
            suggestion: spec.suggestion,
            gradedById: authorId,
            gradedAt: new Date(submittedAt.getTime() + 3600000),
          },
        });
      }
    }
  }
  console.log(`[4] ${candidatesSpec.length} candidats, candidatures, notes et évaluations prêts.`);

  // 5. Shortlist envoyée au client TechCorp Ivoire SA
  const fullstackOffer = offers["Ingénieur Full-Stack TypeScript (Fictif)"];
  let shortlist = await prisma.shortlist.findFirst({
    where: { agencyId: agency.id, jobOfferId: fullstackOffer.id, title: "Shortlist #1 — Top Profils Full-Stack" },
  });

  if (!shortlist) {
    shortlist = await prisma.shortlist.create({
      data: {
        agencyId: agency.id,
        jobOfferId: fullstackOffer.id,
        createdById: authorId,
        title: "Shortlist #1 — Top Profils Full-Stack",
        message: "Bonjour Claire, voici notre sélection de 3 profils validés techniquement et disponibles rapidement pour TechCorp Ivoire.",
        status: "SENT",
        sentAt: new Date(now.getTime() - 2 * 86400000),
      },
    });

    const shortlistEntries = [
      {
        email: "jean.dupont@candidat.test",
        summary: "Architecte Full-Stack expérimenté (7 ans), score 88% au test technique. Excellent relationnel.",
        decision: ClientDecision.INTERESTED,
        reason: "Très bon profil, nous souhaitons le rencontrer cette semaine.",
      },
      {
        email: "aicha.toure@demo-stratos.test",
        summary: "Excellente maîtrise React/Next.js et Docker (score 92%). Expérience en environnement FinTech.",
        decision: ClientDecision.INTERESTED,
        reason: "Profil remarquable sur Next.js, entretien technique à planifier.",
      },
      {
        email: "koffi.nguessan@demo-stratos.test",
        summary: "Solide profil Backend TypeScript/PostgreSQL (score 79%), habitué aux bases de données à fort volume.",
        decision: ClientDecision.NEEDS_INFO,
        reason: "Pouvez-vous préciser ses prétentions salariales exactes et son préavis ?",
      },
    ];

    for (const item of shortlistEntries) {
      const ref = appByEmail[item.email];
      await prisma.shortlistItem.create({
        data: {
          agencyId: agency.id,
          shortlistId: shortlist.id,
          applicationId: ref.applicationId,
          summary: item.summary,
          showTestResult: true,
          showSubscores: true,
          cvShared: true,
          consentStatus: ConsentStatus.GRANTED,
          consentAt: new Date(now.getTime() - 3 * 86400000),
          clientDecision: item.decision,
          clientReason: item.reason,
          clientDecidedAt: new Date(now.getTime() - 1 * 86400000),
        },
      });
    }
  }
  console.log(`[5] Shortlist client prête.`);

  // 6. Entretiens (1 planifié demain + 1 déjà tenu pour les KPIs)
  const jeanRef = appByEmail["jean.dupont@candidat.test"];
  const existingJeanInterview = await prisma.interview.findFirst({
    where: { agencyId: agency.id, applicationId: jeanRef.applicationId },
  });
  if (!existingJeanInterview) {
    const tomorrow = new Date(now.getTime() + 24 * 3600000);
    tomorrow.setUTCHours(10, 0, 0, 0);
    const tomorrowEnd = new Date(tomorrow.getTime() + 60 * 60000);
    await prisma.interview.create({
      data: {
        agencyId: agency.id,
        applicationId: jeanRef.applicationId,
        startsAt: tomorrow,
        endsAt: tomorrowEnd,
        timezone: "Africa/Abidjan",
        mode: InterviewMode.VISIO,
        locationOrLink: "https://meet.google.com/stratos-demo-entretien",
        status: InterviewStatus.SCHEDULED,
        icsUid: `stratos-demo-${randomUUID()}@stratosconseil.test`,
      },
    });
  }

  const yaoRef = appByEmail["yao.kouadio@demo-stratos.test"];
  const existingYaoInterview = await prisma.interview.findFirst({
    where: { agencyId: agency.id, applicationId: yaoRef.applicationId },
  });
  if (!existingYaoInterview) {
    const pastStart = new Date(now.getTime() - 5 * 86400000);
    pastStart.setUTCHours(14, 0, 0, 0);
    const pastEnd = new Date(pastStart.getTime() + 45 * 60000);
    await prisma.interview.create({
      data: {
        agencyId: agency.id,
        applicationId: yaoRef.applicationId,
        startsAt: pastStart,
        endsAt: pastEnd,
        timezone: "Africa/Abidjan",
        mode: InterviewMode.ONSITE,
        locationOrLink: "Siège TechCorp Ivoire — Immeuble SCIAM, Plateau",
        status: InterviewStatus.COMPLETED,
        resultNote: "Entretien très concluant. Offre acceptée et candidat placé.",
        icsUid: `stratos-demo-${randomUUID()}@stratosconseil.test`,
      },
    });
  }
  console.log(`[6] Entretiens planifiés et passés prêts.`);

  // 7. Entrées dans le Journal d'audit pour démonstration
  const existingLogsCount = await prisma.auditLog.count({
    where: { agencyId: agency.id },
  });
  if (existingLogsCount < 3) {
    await prisma.auditLog.createMany({
      data: [
        {
          agencyId: agency.id,
          actorUserId: authorId,
          action: "SHORTLIST_SENT",
          targetType: "Shortlist",
          targetId: shortlist.id,
          metadata: { offerTitle: fullstackOffer.title, candidatesCount: 3 },
          ipAddress: "127.0.0.1",
        },
        {
          agencyId: agency.id,
          actorUserId: authorId,
          action: "DOCUMENT_VIEW",
          targetType: "Candidate",
          targetId: jeanRef.candidateId,
          metadata: { label: "CV_Jean_Dupont.pdf", expiresInSeconds: 600 },
          ipAddress: "127.0.0.1",
        },
        {
          agencyId: agency.id,
          actorUserId: authorId,
          action: "EXCEL_EXPORT",
          targetType: "JobOffer",
          targetId: fullstackOffer.id,
          metadata: { format: "xlsx", rows: 6 },
          ipAddress: "127.0.0.1",
        },
      ],
    });
  }
  console.log(`[7] Journal d'audit alimenté.`);
  console.log("=== Enrichissement Stratos Conseil terminé avec succès ! ===");
}

main()
  .catch((err) => {
    console.error("Erreur lors du seed Stratos démo :", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
