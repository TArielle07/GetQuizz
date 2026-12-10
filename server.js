const express = require('express');
const mongoose = require('mongoose');
const session = require('express-session');
const bcrypt = require('bcryptjs');
//const { User } = require('./models');
const { User, Quiz, Question, Reponse, Tentative, verifierReponses } = require('./models');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Lire les données JSON envoyées par le client
app.use(express.json());

// Servir les fichiers HTML, CSS et JavaScript du dossier public
app.use(express.static('public'));

// Gestion des sessions
app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
        httpOnly: true,
        secure: false,
        maxAge: 1000 * 60 * 30
    }
}));

// Modèle des utilisateurs
/*const User = mongoose.model('User', new mongoose.Schema({
    nom: { type: String, required: true, unique: true },
    mot_de_passe: { type: String, required: true },
    role: {
        type: String,
        enum: ['enseignant', 'etudiant'],
        required: true
    }
}));*/

// Route principale
app.get('/', (req, res) => {
    res.send('Bienvenue sur le serveur GetQuizz !');
});

// Connexion d'un utilisateur
app.post('/api/connexion', async (req, res) => {
    try {
        const { nom, motDePasse } = req.body;

        // Vérifier que les champs sont remplis
        if (!nom || !motDePasse) {
            return res.status(400).json({
                message: 'Veuillez remplir tous les champs.'
            });
        }

        // Chercher l'utilisateur dans la base de données
        const utilisateur = await User.findOne({
            nom: nom.trim()
        });

        // Vérifier le nom et le mot de passe
        if (!utilisateur || !(await bcrypt.compare(motDePasse, utilisateur.mot_de_passe))) {
            return res.status(401).json({
                message: 'Nom ou mot de passe incorrect.'
            });
        }

        // Enregistrer l'utilisateur dans la session
        req.session.utilisateur = {
            nom: utilisateur.nom,
            role: utilisateur.role
        };

        res.json({
            message: 'Connexion réussie.',
            nom: utilisateur.nom,
            role: utilisateur.role
        });

    } catch (err) {
        console.error('Erreur de connexion :', err.message);
        res.status(500).json({
            message: 'Erreur du serveur.'
        });
    }
});

// Vérifier que l'utilisateur est connecté
function verifierConnexion(req, res, next) {
    if (!req.session.utilisateur) {
        return res.status(401).json({
            message: 'Vous devez vous connecter.'
        });
    }

    next();
}

// Vérifier que l'utilisateur connecté est un enseignant
function verifierEnseignant(req, res, next) {
    if (req.session.utilisateur.role !== 'enseignant') {
        return res.status(403).json({
            message: 'Accès réservé aux enseignants.'
        });
    }

    next();
}

// Exemple de route protégée 
app.get('/api/moi', verifierConnexion, (req, res) => {
        res.json({
        nom: req.session.utilisateur.nom,
        role: req.session.utilisateur.role
    });
});

// Déconnexion d'un utilisateur
app.post('/api/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            console.error('Erreur de déconnexion :', err.message);

            return res.status(500).json({
                message: 'Impossible de fermer la session.'
            });
        }

        res.clearCookie('connect.sid');

        res.json({
            message: 'Déconnexion réussie.'
        });
    });
});

// Connexion d'un utilisateur
app.post('/api/login', async (req, res) => {
    try {
        const { nom, motDePasse } = req.body;

        if (!nom || !motDePasse) {
            return res.status(400).json({ message: 'Veuillez remplir tous les champs.' });
        }

        const utilisateur = await User.findOne({ nom: nom.trim() });

        if (!utilisateur || !(await bcrypt.compare(motDePasse, utilisateur.mot_de_passe))) {
            return res.status(401).json({ message: 'Nom ou mot de passe incorrect.' });
        }

        req.session.utilisateur = { id: utilisateur._id, nom: utilisateur.nom, role: utilisateur.role };
        res.json({ nom: utilisateur.nom, role: utilisateur.role });

    } catch (err) {
        console.error('Erreur de connexion :', err.message);
        res.status(500).json({ message: 'Erreur du serveur.' });
    }
});

// Infos de l'enseignant connecté (pour afficher son nom)
app.get('/api/enseignant', (req, res) => {
    if (!req.session.utilisateur || req.session.utilisateur.role !== 'enseignant') {
        return res.status(401).json({ message: 'Vous devez vous connecter.' });
    }
    res.json(req.session.utilisateur);
});

// Déconnexion
app.post('/api/logout', (req, res) => {
    req.session.destroy(() => {
        res.json({ message: 'Déconnexion réussie.' });
    });
});


// ===== QUIZ =====
// Valeurs du formulaire -> valeurs de la base de données
const TYPES = { choix: 'qcm', vf: 'vrai_faux' };

// Créer un quiz (brouillon ou publié) avec ses questions et ses réponses
app.post('/api/quiz', verifierConnexion, verifierEnseignant, async (req, res) => {
    try {
        const { titre, description, theme, difficulte, statut } = req.body;
        const questions = Array.isArray(req.body.questions) ? req.body.questions : [];
        const publier = statut === 'publie';

        // Règles pour tous les quiz
        if (!titre || titre.trim() === '') {
            return res.status(400).json({ message: 'Le titre du quiz est obligatoire.' });
        }
        //if (questions.length > 5) {
        //    return res.status(400).json({ message: 'Un quiz peut avoir au maximum 5 questions.' });
       // }

        // Règles en plus pour publier
        if (publier) {
            if (!description || !theme || !difficulte) {
                return res.status(400).json({ message: 'Pour publier, remplissez tous les champs.' });
            }
            if (questions.length === 0) {
                return res.status(400).json({ message: 'Un quiz publié doit avoir au moins une question.' });
            }
        }

        // 1. Vérifier toutes les questions AVANT d'enregistrer quoi que ce soit
        const questionsValides = [];
        for (let i = 0; i < questions.length; i++) {
            const q = questions[i];
            const prefixe = `Question ${i + 1} : `;
            const type = TYPES[q.type];
            const texte = (q.texte || '').trim();

            if (!texte) {
                return res.status(400).json({ message: prefixe + "l'intitulé est obligatoire." });
            }
            if (!type) {
                return res.status(400).json({ message: prefixe + 'type de question invalide.' });
            }

            // On garde les réponses remplies ; "correcte" (front) devient "estBonne" (base)
            const reponses = (Array.isArray(q.reponses) ? q.reponses : [])
                .filter(r => r.texte && r.texte.trim() !== '')
                .map(r => ({ texte: r.texte.trim(), estBonne: r.correcte === true }));

            // Les règles QCM / Vrai-Faux s'appliquent quand on publie
            if (publier) {
                const erreur = verifierReponses(type, reponses);
                if (erreur) {
                    return res.status(400).json({ message: prefixe + erreur });
                }
            }

            questionsValides.push({ texte, type, reponses });
        }

        // 2. Enregistrer le quiz, relié à l'enseignant de la session
        const quiz = await Quiz.create({
            titre: titre.trim(),
            description: description ? description.trim() : '',
            theme: theme ? theme.trim() : '',
            difficulte: difficulte || undefined,
            publie: publier,
            enseignant: req.session.utilisateur.id
        });

        // 3. Enregistrer chaque question, puis ses réponses
        for (const q of questionsValides) {
            const question = await Question.create({ quiz: quiz._id, texte: q.texte, type: q.type });
            if (q.reponses.length > 0) {
                await Reponse.create(q.reponses.map(r => ({ ...r, question: question._id })));
            }
        }

        res.status(201).json({ message: 'Quiz enregistré.', quizId: quiz._id });

    } catch (err) {
        if (err.name === 'ValidationError') {
            return res.status(400).json({ message: 'Les informations du quiz sont invalides.' });
        }
        console.error('Erreur création quiz :', err.message);
        res.status(500).json({ message: 'Erreur du serveur.' });
    }
});

// Modifier un quiz complet (terminer un brouillon) : même format que la création
// Les anciennes questions et réponses sont remplacées par celles du formulaire
app.put('/api/quiz/:id', verifierConnexion, verifierEnseignant, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(404).json({ message: 'Quiz introuvable.' });
        }
        const quiz = await Quiz.findOne({ _id: req.params.id, enseignant: req.session.utilisateur.id });
        if (!quiz) {
            return res.status(404).json({ message: 'Quiz introuvable.' });
        }

        const { titre, description, theme, difficulte, statut } = req.body;
        const questions = Array.isArray(req.body.questions) ? req.body.questions : [];
        const publier = statut === 'publie';

        if (!titre || titre.trim() === '') {
            return res.status(400).json({ message: 'Le titre du quiz est obligatoire.' });
        }
        if (publier) {
            if (!description || !theme || !difficulte) {
                return res.status(400).json({ message: 'Pour publier, remplissez tous les champs.' });
            }
            if (questions.length === 0) {
                return res.status(400).json({ message: 'Un quiz publié doit avoir au moins une question.' });
            }
        }

        // 1. Vérifier toutes les questions AVANT de modifier quoi que ce soit
        const questionsValides = [];
        for (let i = 0; i < questions.length; i++) {
            const q = questions[i];
            const prefixe = `Question ${i + 1} : `;
            const type = TYPES[q.type];
            const texte = (q.texte || '').trim();

            if (!texte) {
                return res.status(400).json({ message: prefixe + "l'intitulé est obligatoire." });
            }
            if (!type) {
                return res.status(400).json({ message: prefixe + 'type de question invalide.' });
            }

            const reponses = (Array.isArray(q.reponses) ? q.reponses : [])
                .filter(r => r.texte && r.texte.trim() !== '')
                .map(r => ({ texte: r.texte.trim(), estBonne: r.correcte === true }));

            if (publier) {
                const erreur = verifierReponses(type, reponses);
                if (erreur) {
                    return res.status(400).json({ message: prefixe + erreur });
                }
            }
            questionsValides.push({ texte, type, reponses });
        }

        // 2. Mettre à jour les informations du quiz
        quiz.titre = titre.trim();
        quiz.description = description ? description.trim() : '';
        quiz.theme = theme ? theme.trim() : '';
        quiz.difficulte = difficulte || undefined;
        quiz.publie = publier;
        await quiz.save();

        // 3. Remplacer les anciennes questions et réponses
        const anciennes = await Question.find({ quiz: quiz._id });
        await Reponse.deleteMany({ question: { $in: anciennes.map(q => q._id) } });
        await Question.deleteMany({ quiz: quiz._id });

        for (const q of questionsValides) {
            const question = await Question.create({ quiz: quiz._id, texte: q.texte, type: q.type });
            if (q.reponses.length > 0) {
                await Reponse.insertMany(q.reponses.map(r => ({ ...r, question: question._id })));
            }
        }

        res.json({ message: 'Quiz modifié.', quizId: quiz._id });

    } catch (err) {
        if (err.name === 'ValidationError') {
            return res.status(400).json({ message: 'Les informations du quiz sont invalides.' });
        }
        console.error('Erreur modification quiz :', err.message);
        res.status(500).json({ message: 'Erreur du serveur.' });
    }
});

// Liste des quiz de l'enseignant connecté
// /api/quiz?statut=publie -> Mes quiz   |   /api/quiz?statut=brouillon -> Brouillons
app.get('/api/quiz', verifierConnexion, verifierEnseignant, async (req, res) => {
    try {
        const filtre = { enseignant: req.session.utilisateur.id };
        if (req.query.statut === 'publie') filtre.publie = true;
        if (req.query.statut === 'brouillon') filtre.publie = false;

        const quiz = await Quiz.find(filtre).sort({ updatedAt: -1 });
        res.json(quiz);
    } catch (err) {
        console.error('Erreur liste des quiz :', err.message);
        res.status(500).json({ message: 'Erreur du serveur.' });
    }
});


// Un quiz avec ses questions et leurs réponses (pour terminer un brouillon)
app.get('/api/quiz/:id', verifierConnexion, verifierEnseignant, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(404).json({ message: 'Quiz introuvable.' });
        }
        const quiz = await Quiz.findOne({ _id: req.params.id, enseignant: req.session.utilisateur.id });
        if (!quiz) {
            return res.status(404).json({ message: 'Quiz introuvable.' });
        }

        const questions = await Question.find({ quiz: quiz._id }).sort({ createdAt: 1 }).lean();
        const reponses = await Reponse.find({ question: { $in: questions.map(q => q._id) } }).lean();

        // On range chaque réponse sous sa question
        const resultat = questions.map(q => ({
            ...q,
            reponses: reponses.filter(r => String(r.question) === String(q._id))
        }));

        res.json({ quiz, questions: resultat });
    } catch (err) {
        console.error('Erreur affichage quiz :', err.message);
        res.status(500).json({ message: 'Erreur du serveur.' });
    }
});


// ===== MODIFIER / SUPPRIMER / PUBLIER (enseignant) =====
// Retrouve une question SEULEMENT si son quiz appartient à l'enseignant connecté
async function trouverQuestionDeLEnseignant(idQuestion, idEnseignant) {
    if (!mongoose.isValidObjectId(idQuestion)) return null;
    const question = await Question.findById(idQuestion);
    if (!question) return null;
    const quiz = await Quiz.findOne({ _id: question.quiz, enseignant: idEnseignant });
    if (!quiz) return null;
    return { question, quiz };
}

// Publier un brouillon (seulement s'il est complet)
app.put('/api/quiz/:id/publier', verifierConnexion, verifierEnseignant, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(404).json({ message: 'Quiz introuvable.' });
        }
        const quiz = await Quiz.findOne({ _id: req.params.id, enseignant: req.session.utilisateur.id });
        if (!quiz) {
            return res.status(404).json({ message: 'Quiz introuvable.' });
        }
        if (!quiz.description || !quiz.theme || !quiz.difficulte) {
            return res.status(400).json({
                message: 'Pour publier, remplissez la description, le thème et la difficulté.'
            });
        }

        const questions = await Question.find({ quiz: quiz._id }).sort({ createdAt: 1 });
        if (questions.length === 0) {
            return res.status(400).json({ message: 'Un quiz publié doit avoir au moins une question.' });
        }

        // Chaque question doit respecter les règles QCM / Vrai-Faux
        for (let i = 0; i < questions.length; i++) {
            const reponses = await Reponse.find({ question: questions[i]._id });
            const erreur = verifierReponses(questions[i].type, reponses);
            if (erreur) {
                return res.status(400).json({ message: `Question ${i + 1} : ${erreur}` });
            }
        }

        quiz.publie = true;
        await quiz.save();
        res.json({ message: 'Quiz publié.' });
    } catch (err) {
        console.error('Erreur publication :', err.message);
        res.status(500).json({ message: 'Erreur du serveur.' });
    }
});

// Modifier une question et ses réponses
// Même format que la création : { texte, type: "choix"|"vf", reponses: [ { texte, correcte } ] }
app.put('/api/questions/:id', verifierConnexion, verifierEnseignant, async (req, res) => {
    try {
        const trouve = await trouverQuestionDeLEnseignant(req.params.id, req.session.utilisateur.id);
        if (!trouve) {
            return res.status(404).json({ message: 'Question introuvable.' });
        }
        const { question, quiz } = trouve;

        const texte = (req.body.texte || '').trim();
        const type = TYPES[req.body.type];
        if (!texte) {
            return res.status(400).json({ message: "L'intitulé est obligatoire." });
        }
        if (!type) {
            return res.status(400).json({ message: 'Type de question invalide.' });
        }

        const reponses = (Array.isArray(req.body.reponses) ? req.body.reponses : [])
            .filter(r => r.texte && r.texte.trim() !== '')
            .map(r => ({ texte: r.texte.trim(), estBonne: r.correcte === true }));

        // Même règle qu'à la création : un quiz publié doit rester valide
        if (quiz.publie) {
            const erreur = verifierReponses(type, reponses);
            if (erreur) {
                return res.status(400).json({ message: erreur });
            }
        }

        question.texte = texte;
        question.type = type;
        await question.save();

        // On remplace les anciennes réponses par les nouvelles
        await Reponse.deleteMany({ question: question._id });
        if (reponses.length > 0) {
            await Reponse.insertMany(reponses.map(r => ({ ...r, question: question._id })));
        }

        res.json({ message: 'Question modifiée.' });
    } catch (err) {
        console.error('Erreur modification question :', err.message);
        res.status(500).json({ message: 'Erreur du serveur.' });
    }
});

// Supprimer une question et ses réponses
app.delete('/api/questions/:id', verifierConnexion, verifierEnseignant, async (req, res) => {
    try {
        const trouve = await trouverQuestionDeLEnseignant(req.params.id, req.session.utilisateur.id);
        if (!trouve) {
            return res.status(404).json({ message: 'Question introuvable.' });
        }
        const { question, quiz } = trouve;

        // Un quiz publié ne peut pas se retrouver sans question
        if (quiz.publie) {
            const nb = await Question.countDocuments({ quiz: quiz._id });
            if (nb <= 1) {
                return res.status(400).json({ message: 'Un quiz publié doit garder au moins une question.' });
            }
        }

        await Reponse.deleteMany({ question: question._id });
        await question.deleteOne();
        res.json({ message: 'Question supprimée.' });
    } catch (err) {
        console.error('Erreur suppression question :', err.message);
        res.status(500).json({ message: 'Erreur du serveur.' });
    }
});

// ===== SPRINT 4 : CACHER, SUPPRIMER, RÉSULTATS (enseignant) =====

// Cacher un quiz publié pour le modifier : il repasse en brouillon.
// Les étudiants ne le voient plus jusqu'à ce que le professeur clique sur « Publier ».
app.put('/api/quiz/:id/depublier', verifierConnexion, verifierEnseignant, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(404).json({
                message: 'Quiz introuvable.'
            });
        }

        const quiz = await Quiz.findOne({
            _id: req.params.id,
            enseignant: req.session.utilisateur.id
        });

        if (!quiz) {
            return res.status(404).json({
                message: 'Quiz introuvable.'
            });
        }

        quiz.publie = false;
        await quiz.save();

        res.json({
            message: 'Quiz caché aux étudiants pendant la modification.'
        });

    } catch (err) {
        console.error('Erreur dépublication :', err.message);

        res.status(500).json({
            message: 'Erreur du serveur.'
        });
    }
});


// Supprimer un quiz (US12) :
// ses questions, leurs réponses et les tentatives des étudiants
app.delete('/api/quiz/:id', verifierConnexion, verifierEnseignant, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(404).json({
                message: 'Quiz introuvable.'
            });
        }

        const quiz = await Quiz.findOne({
            _id: req.params.id,
            enseignant: req.session.utilisateur.id
        });

        if (!quiz) {
            return res.status(404).json({
                message: 'Quiz introuvable.'
            });
        }

        // Récupérer les questions du quiz
        const questions = await Question.find({
            quiz: quiz._id
        });

        // Supprimer les réponses associées aux questions
        await Reponse.deleteMany({
            question: {
                $in: questions.map(q => q._id)
            }
        });

        // Supprimer les questions
        await Question.deleteMany({
            quiz: quiz._id
        });

        // Supprimer les tentatives des étudiants
        await Tentative.deleteMany({
            quiz: quiz._id
        });

        // Supprimer le quiz
        await quiz.deleteOne();

        res.json({
            message: 'Quiz supprimé.'
        });

    } catch (err) {
        console.error('Erreur suppression quiz :', err.message);

        res.status(500).json({
            message: 'Erreur du serveur.'
        });
    }
});
// Statistiques d'une liste de tentatives
function statistiques(tentatives) {
    const nb = tentatives.length;
    const pourcentages = tentatives.map(t => t.pourcentage);

    return {
        nbEtudiants: nb,

        moyenne: nb > 0
            ? Math.round(
                pourcentages.reduce((a, b) => a + b, 0) / nb
            )
            : 0,

        nbReussis: tentatives.filter(
            t => t.pourcentage >= 60
        ).length,

        meilleure: nb > 0
            ? Math.max(...pourcentages)
            : 0,

        plusBasse: nb > 0
            ? Math.min(...pourcentages)
            : 0
    };
}


// Tableau de bord des résultats (US11) :
// statistiques + chaque étudiant + détail de ses réponses
app.get('/api/resultats', verifierConnexion, verifierEnseignant, async (req, res) => {
    try {
        // Récupérer les quiz appartenant à l'enseignant connecté
        const quizDuProf = await Quiz.find({
            enseignant: req.session.utilisateur.id
        })
            .select('titre publie')
            .sort({ createdAt: 1 })
            .lean();

        // Récupérer toutes les tentatives liées à ses quiz
        const tentatives = await Tentative.find({
            quiz: {
                $in: quizDuProf.map(q => q._id)
            }
        })
            .populate('etudiant', 'nom')
            .sort({ createdAt: 1 })
            .lean();

        // Organiser les résultats par quiz
        const parQuiz = quizDuProf.map(q => {
            const lignes = tentatives
                .filter(t => String(t.quiz) === String(q._id))
                .map(t => ({
                    etudiant: t.etudiant
                        ? t.etudiant.nom
                        : 'Étudiant supprimé',

                    score: t.score,
                    total: t.total,
                    pourcentage: t.pourcentage,
                    reussi: t.pourcentage >= 60,
                    bonnes: t.score,
                    mauvaises: t.total - t.score,
                    date: t.createdAt,
                    details: detailTentative(t)
                }));

            return {
                _id: q._id,
                titre: q.titre,
                publie: q.publie,
                stats: statistiques(lignes),
                tentatives: lignes
            };
        });

        // Envoyer les statistiques globales et les résultats par quiz
        res.json({
            global: statistiques(tentatives),
            quiz: parQuiz
        });

    } catch (err) {
        console.error('Erreur résultats :', err.message);

        res.status(500).json({
            message: 'Erreur du serveur.'
        });
    }
});

// ===== MOT DE PASSE =====
app.put('/api/mot-de-passe', verifierConnexion, async (req, res) => {
    try {
        const { ancien, nouveau } = req.body;

        if (!ancien || !nouveau) {
            return res.status(400).json({ message: 'Veuillez remplir tous les champs.' });
        }
        if (nouveau.length < 8) {
            return res.status(400).json({ message: 'Minimum 8 caractères.' });
        }

        const utilisateur = await User.findById(req.session.utilisateur.id);
        if (!utilisateur || !(await bcrypt.compare(ancien, utilisateur.mot_de_passe))) {
            return res.status(401).json({ message: 'Ancien mot de passe incorrect.' });
        }

        utilisateur.mot_de_passe = nouveau;
        await utilisateur.save(); // le pre('save') de models.js hache le mot de passe

        res.json({ message: 'Mot de passe modifié.' });
    } catch (err) {
        console.error('Erreur mot de passe :', err.message);
        res.status(500).json({ message: 'Erreur du serveur.' });
    }
});




// ===== ÉTUDIANT =====
// Vérifier que l'utilisateur connecté est un étudiant
function verifierEtudiant(req, res, next) {
    if (req.session.utilisateur.role !== 'etudiant') {
        return res.status(403).json({ message: 'Accès réservé aux étudiants.' });
    }
    next();
}

// Infos de l'étudiant connecté (pour afficher son nom)
app.get('/api/etudiant', verifierConnexion, verifierEtudiant, (req, res) => {
    res.json(req.session.utilisateur);
});


// Liste des quiz PUBLIÉS seulement (les brouillons ne sortent jamais)
// dejaFait = true si l'étudiant a déjà répondu : le bouton « Répondre » sera désactivé
app.get('/api/etudiant/quiz', verifierConnexion, verifierEtudiant, async (req, res) => {
    try {
        const quiz = await Quiz.find({ publie: true })
            .select('titre description theme difficulte updatedAt')
            .sort({ updatedAt: -1 })
            .lean();

        // Les tentatives de CET étudiant
        const tentatives = await Tentative.find({
            etudiant: req.session.utilisateur.id
        }).lean();

        const resultat = quiz.map(q => {
            const t = tentatives.find(
                t => String(t.quiz) === String(q._id)
            );

            return {
                ...q,
                dejaFait: Boolean(t),
                score: t ? t.score : null,
                total: t ? t.total : null,
                pourcentage: t ? t.pourcentage : null
            };
        });

        res.json(resultat);

    } catch (err) {
        console.error('Erreur liste étudiant :', err.message);
        res.status(500).json({ message: 'Erreur du serveur.' });
    }
});

// Un quiz publié avec ses questions, SANS les bonnes réponses
// Si l'étudiant y a déjà répondu : 409, il ne peut pas le refaire
app.get('/api/etudiant/quiz/:id', verifierConnexion, verifierEtudiant, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(404).json({ message: 'Quiz introuvable.' });
        }
        // publie: true -> un brouillon (ou un quiz en cours de modification) répond 404
        const quiz = await Quiz.findOne({ _id: req.params.id, publie: true })
            .select('titre description theme difficulte');
        if (!quiz) {
            return res.status(404).json({ message: 'Quiz introuvable.' });
        }

        const dejaFait = await Tentative.findOne({ etudiant: req.session.utilisateur.id, quiz: quiz._id });
        if (dejaFait) {
            return res.status(409).json({ message: 'Vous avez déjà répondu à ce quiz.' });
        }

        const questions = await Question.find({ quiz: quiz._id })
            .select('texte type').sort({ createdAt: 1, _id: 1 }).lean();
        // select('texte question') : le champ estBonne n'est PAS envoyé
        const reponses = await Reponse.find({ question: { $in: questions.map(q => q._id) } })
            .select('texte question').sort({ _id: 1 }).lean();

        const resultat = questions.map(q => ({
            ...q,
            reponses: reponses
                .filter(r => String(r.question) === String(q._id))
                .map(r => ({ _id: r._id, texte: r.texte }))
        }));

        res.json({ quiz, questions: resultat });
    } catch (err) {
        console.error('Erreur quiz étudiant :', err.message);
        res.status(500).json({ message: 'Erreur du serveur.' });
    }
});

// Détail d'une tentative pour l'affichage : Q1 = 1, Q2 = 0, ...
function detailTentative(tentative) {
    return tentative.reponses.map((r, i) => ({
        numero: i + 1,
        question: r.questionTexte,
        votreReponse: r.reponseTexte,
        bonneReponse: r.bonneReponseTexte,
        points: r.estBonne ? 1 : 0
    }));
}

// Soumettre ses réponses (UNE seule fois)
app.post('/api/etudiant/quiz/:id/soumettre', verifierConnexion, verifierEtudiant, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(404).json({
                message: 'Quiz introuvable.'
            });
        }

        const quiz = await Quiz.findOne({
            _id: req.params.id,
            publie: true
        });

        if (!quiz) {
            return res.status(404).json({
                message: 'Quiz introuvable.'
            });
        }

        // Une seule tentative : on refuse une 2e soumission
        // (même après F5 ou reconnexion)
        const dejaFait = await Tentative.findOne({
            etudiant: req.session.utilisateur.id,
            quiz: quiz._id
        });

        if (dejaFait) {
            return res.status(409).json({
                message: 'Vous avez déjà répondu à ce quiz.'
            });
        }

        const questions = await Question.find({
            quiz: quiz._id
        }).sort({ createdAt: 1, _id: 1 });

        const reponsesQuiz = await Reponse.find({
            question: {
                $in: questions.map(q => q._id)
            }
        });

        const envoyees = Array.isArray(req.body.reponses)
            ? req.body.reponses
            : [];

        // Vérifier que CHAQUE question a reçu une réponse valide
        const lignes = [];

        for (let i = 0; i < questions.length; i++) {
            const q = questions[i];

            const choix = envoyees.find(
                r => String(r.question) === String(q._id)
            );

            const reponsesDeQ = reponsesQuiz.filter(
                r => String(r.question) === String(q._id)
            );

            // La réponse choisie doit exister ET appartenir à cette question
            const reponse = choix && reponsesDeQ.find(
                r => String(r._id) === String(choix.reponse)
            );

            if (!reponse) {
                return res.status(400).json({
                    message: `Question ${i + 1} : choisissez une réponse.`
                });
            }

            const bonne = reponsesDeQ.find(r => r.estBonne);

            lignes.push({
                question: q._id,
                reponse: reponse._id,
                questionTexte: q.texte,
                reponseTexte: reponse.texte,
                bonneReponseTexte: bonne ? bonne.texte : '',
                estBonne: reponse.estBonne
            });
        }

        // Score et pourcentage calculés sur le serveur
        const score = lignes.filter(l => l.estBonne).length;
        const total = questions.length;

        const pourcentage = total > 0
            ? Math.round((score / total) * 100)
            : 0;

        // Enregistrer la tentative dans la base de données
        const tentative = await Tentative.create({
            etudiant: req.session.utilisateur.id,
            quiz: quiz._id,
            reponses: lignes,
            score,
            total,
            pourcentage
        });

        res.status(201).json({
            message: 'Réponses envoyées.',
            tentativeId: tentative._id,
            score,
            total,
            pourcentage
        });

    } catch (err) {
        // Code 11000 : la base a bloqué un doublon
        // (deux clics très rapides sur Soumettre)
        if (err.code === 11000) {
            return res.status(409).json({
                message: 'Vous avez déjà répondu à ce quiz.'
            });
        }

        console.error('Erreur soumission :', err.message);

        res.status(500).json({
            message: 'Erreur du serveur.'
        });
    }
});

// Résultat de l'étudiant connecté pour un quiz :
// note, pourcentage et détail par question
app.get('/api/etudiant/quiz/:id/resultat', verifierConnexion, verifierEtudiant, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(404).json({
                message: 'Résultat introuvable.'
            });
        }

        const tentative = await Tentative.findOne({
            etudiant: req.session.utilisateur.id,
            quiz: req.params.id
        }).populate('quiz', 'titre');

        if (!tentative) {
            return res.status(404).json({
                message: 'Résultat introuvable.'
            });
        }

        res.json({
            titre: tentative.quiz
                ? tentative.quiz.titre
                : 'Quiz supprimé',
            score: tentative.score,
            total: tentative.total,
            pourcentage: tentative.pourcentage,
            reussi: tentative.pourcentage >= 60,
            details: detailTentative(tentative)
        });

    } catch (err) {
        console.error('Erreur résultat étudiant :', err.message);

        res.status(500).json({
            message: 'Erreur du serveur.'
        });
    }
});


// Connexion MongoDB et démarrage du serveur
mongoose.connect(process.env.MONGO_URI)
    .then(() => {
        console.log('Connecté à MongoDB');

        app.listen(PORT, () => {
            console.log(`Serveur GetQuizz lancé sur http://localhost:${PORT}`);
        });
    })
    .catch(err => {
        console.error('Erreur de connexion MongoDB :', err.message);
    });