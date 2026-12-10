// Prépare la base pour la démonstration du Sprint 4 (prérequis du prof) :
// 1. supprime tous les quiz, questions, réponses, tentatives et comptes étudiants
// 2. crée les 4 comptes étudiants (mots de passe hachés par models.js)
// 3. crée et publie les 2 quiz de la fiche, avec leurs bonnes réponses
// Lancer avec : node preparer-demo.js

const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);
require('dotenv').config();

const mongoose = require('mongoose');
const { User, Quiz, Question, Reponse, Tentative } = require('./models');

// >>> Nom EXACT du compte enseignant qui possédera les 2 quiz <<<
const NOM_ENSEIGNANT = 'Farid';

const ETUDIANTS = [
    { nom: 'PAUL', mot_de_passe: 'Paul2026' },
    { nom: 'SAMIA', mot_de_passe: 'Samia2026' },
    { nom: 'ILIANE', mot_de_passe: 'Iliane2026' },
    { nom: 'ILIAS', mot_de_passe: 'Ilias2026' }
];

// bonne : position de la bonne réponse (0 = la première).
// >>> Vérifiez les bonnes réponses marquées « À VÉRIFIER » avec vos notes de cours <<<
const QUIZ = [
    {
        titre: 'Quiz : Approche traditionnelle',
        description: 'Notions de base de la gestion de projet traditionnelle',
        theme: 'Gestion de projet',
        difficulte: 'facile',
        questions: [
            { texte: 'Une définition du projet garantit :', type: 'qcm', bonne: 1, // À VÉRIFIER
              reponses: [
                "La compréhension des rôles et des responsabilités entre les différents membres " +
                    "de l'équipe du projet dans la réalisation des exigences du projet.",
                "La compréhension commune de l'objectif, des exigences, des besoins financiers, " +
                    "des risques et des contraintes du projet.",
                "La réduction des conflits entre les membres de l'équipe du projet."
              ] },
            { texte: 'Qui est le principal décideur en cas de changement majeur dans la livraison du projet ?',
              type: 'qcm',
              bonne: 3, // À VÉRIFIER
              reponses: ['Le mandataire.', "L'équipe du projet", 'Le chef de projet.', 'Le promoteur.'] },
            { texte: 'Parmi les informations suivantes, lesquelles sont de la responsabilité du chef de projet ?',
              type: 'qcm',
              bonne: 4,
              reponses: ['Affecter le personnel', 'Planifier le projet', 'Identifier les tâches à réaliser',
                         "Évaluer la performance de l'équipe", 'Tous les choix sont corrects.'] },
            { texte: 'Un projet est défini comme étant unique et temporaire, avec un début et une fin indéfinie.',
              type: 'vrai_faux', bonne: 1, reponses: ['Vrai', 'Faux'] }
        ]
    },
    {
        titre: 'Quiz : Approche Agile',
        description: "Notions de base de l'approche Agile et de Scrum",
        theme: 'Agile',
        difficulte: 'facile',
        questions: [
            { texte: "L'approche Agile est une approche basée sur la prédiction", type: 'vrai_faux',
              bonne: 1, reponses: ['Vrai', 'Faux'] },
            { texte: "L'objectif de chaque sprint est de produire des fonctionnalités entièrement fonctionnelles",
              type: 'vrai_faux', bonne: 0, reponses: ['Vrai', 'Faux'] },
            { texte: 'En quelle année a été écrit le Manifeste Agile ?', type: 'qcm',
              bonne: 3, reponses: ['2000', '2013', '2005', '2001', '2017'] },
            { texte: "Quand une réunion est effectuée avec l'équipe Agile (exemple l'équipe de Scrum Master) ?",
              type: 'qcm', bonne: 1, // À VÉRIFIER
              reponses: ["Chaque fois que l'équipe suggère", 'À la fin de chaque Sprint', 'En cas de besoin',
                         'Chaque fois que le Product Owner suggère', 'Chaque fois que le Scrum Master suggère'] }
        ]
    }
];

const pause = ms => new Promise(r => setTimeout(r, ms));

async function preparer() {
    await mongoose.connect(process.env.MONGO_URI);

    const enseignant = await User.findOne({ nom: NOM_ENSEIGNANT, role: 'enseignant' });
    if (!enseignant) throw new Error(`Enseignant « ${NOM_ENSEIGNANT} » introuvable : changez NOM_ENSEIGNANT`);

    // 1. Tout vider (sauf les enseignants)
    await Tentative.deleteMany({});
    await Reponse.deleteMany({});
    await Question.deleteMany({});
    await Quiz.deleteMany({});
    await User.deleteMany({ role: { $ne: 'enseignant' } });
    console.log('Anciens quiz, résultats et comptes étudiants supprimés.');

    // 2. Les 4 étudiants (save() déclenche le hachage du mot de passe)
    for (const e of ETUDIANTS) {
        await new User({ ...e, role: 'etudiant' }).save();
        console.log(`Étudiant créé : ${e.nom} / ${e.mot_de_passe}`);
    }

    // 3. Les 2 quiz, publiés
    for (const q of QUIZ) {
        const quiz = await Quiz.create({
            titre: q.titre, description: q.description, theme: q.theme,
            difficulte: q.difficulte, publie: true, enseignant: enseignant._id
        });
        for (const question of q.questions) {
            const doc = await Question.create({ quiz: quiz._id, texte: question.texte, type: question.type });
            await Reponse.insertMany(question.reponses.map((texte, i) =>
                ({ question: doc._id, texte, estBonne: i === question.bonne })));
            await pause(20); // garde l'ordre des questions
        }
        console.log(`Quiz créé et publié : ${q.titre} (${q.questions.length} questions)`);
    }

    await mongoose.disconnect();
    console.log('Terminé : la base est prête pour la démonstration.');
}

preparer().catch(err => {
    console.error('Erreur :', err.message);
    process.exit(1);
});
