/* =========================================================
   PAGE GÉRER UN QUIZ (gerer-quiz.html?id=...) — US05, US06, US07, US12
   Brouillon : questions modifiables, Publier
   Publié    : lecture seule ; « Modifier ce quiz » le cache aux étudiants
   Toujours  : Supprimer le quiz (avec confirmation)
   ========================================================= */
{
    let idQuiz = new URLSearchParams(window.location.search).get("id");

    let elTitre = document.querySelector("#gq-titre");
    let elStatut = document.querySelector("#gq-statut");
    let elDetails = document.querySelector("#gq-details");
    let elRetour = document.querySelector("#gq-retour");
    let elBtnPublier = document.querySelector("#btn-publier");
    let elBtnModifierInfos = document.querySelector("#btn-modifier-infos");
    let elBtnCacher = document.querySelector("#btn-cacher");
    let elBtnSupprimerQuiz = document.querySelector("#btn-supprimer-quiz");
    let elInfoPublie = document.querySelector("#gq-info-publie");
    let elMessage = document.querySelector("#gq-message");
    let elListe = document.querySelector("#gq-questions");

    let quizActuel = null;

    // Bouton « Modifier le quiz » : ouvre le formulaire de création, déjà rempli
    elBtnModifierInfos.href = "creer-quiz.html?id=" + idQuiz;

    function afficherMessage(texte, succes) {
        elMessage.textContent = texte;
        elMessage.className = "quiz-message" + (succes ? " succes" : "");
    }

    // Charger le quiz et ses questions (GET /api/quiz/:id)
    async function chargerQuiz() {
        try {
            let reponse = await fetch(API_URL + "/quiz/" + idQuiz);
            let donnees = await reponse.json();
            if (!reponse.ok) {
                elTitre.textContent = donnees.message || "Quiz introuvable.";
                elBtnSupprimerQuiz.hidden = true;
                return;
            }

            quizActuel = donnees.quiz;
            let publie = quizActuel.publie;

            elTitre.textContent = quizActuel.titre;
            elDetails.textContent = [quizActuel.theme, quizActuel.difficulte].filter(Boolean).join(" · ");

            // Statut Brouillon / Publié
            elStatut.textContent = publie ? "Publié" : "Brouillon";
            elStatut.className = "statut " + (publie ? "statut-publie" : "statut-brouillon");

            // Boutons selon le statut
            elBtnPublier.hidden = publie;
            elBtnModifierInfos.hidden = publie;
            elBtnCacher.hidden = !publie;
            elInfoPublie.hidden = !publie;

            // Le lien retour ramène à la bonne liste
            elRetour.href = publie ? "mes-quiz.html" : "brouillons.html";
            elRetour.textContent = publie ? "← Retour à mes quiz" : "← Retour aux brouillons";

            afficherQuestions(donnees.questions, publie);
        } catch (error) {
            elTitre.textContent = "Impossible de charger le quiz.";
        }
    }

    // Une carte par question : intitulé, type, réponses, boutons (seulement pour un brouillon)
    function afficherQuestions(questions, publie) {
        elListe.innerHTML = "";

        if (questions.length === 0) {
            let elVide = document.createElement("p");
            elVide.textContent = "Ce quiz n'a pas encore de question.";
            elListe.appendChild(elVide);
            return;
        }

        questions.forEach((question, index) => {
            let elCarte = document.createElement("article");
            elCarte.className = "quiz-question";

            let elTexte = document.createElement("h2");
            elTexte.textContent = (index + 1) + ". " + question.texte;

            let elType = document.createElement("p");
            elType.className = "gq-type";
            elType.textContent = question.type === "vrai_faux" ? "Vrai / Faux" : "Choix multiples";

            let elReponses = document.createElement("ul");
            elReponses.className = "gq-reponses";
            question.reponses.forEach(rep => {
                let elLi = document.createElement("li");
                elLi.textContent = rep.texte + (rep.estBonne ? " ✓ bonne réponse" : "");
                if (rep.estBonne) elLi.className = "gq-bonne";
                elReponses.appendChild(elLi);
            });

            elCarte.append(elTexte, elType, elReponses);

            // Quiz publié : lecture seule (il faut d'abord cliquer sur « Modifier ce quiz »)
            if (!publie) {
                let elActions = document.createElement("div");
                elActions.className = "gq-actions";

                // Bouton Modifier : ouvre la page d'édition de CETTE question
                let elModifier = document.createElement("a");
                elModifier.className = "bouton bouton-blanc";
                elModifier.href = "modifier-question.html?quiz=" + idQuiz + "&question=" + question._id;
                elModifier.textContent = "Modifier";

                // Bouton Supprimer : demande une confirmation avant
                let elSupprimer = document.createElement("button");
                elSupprimer.type = "button";
                elSupprimer.className = "bouton";
                elSupprimer.textContent = "Supprimer";
                elSupprimer.addEventListener("click", () => supprimerQuestion(question));

                elActions.append(elModifier, elSupprimer);
                elCarte.appendChild(elActions);
            }

            elListe.appendChild(elCarte);
        });
    }

    // Supprimer une question (US06) : confirmation, puis DELETE
    async function supprimerQuestion(question) {
        let ok = confirm("Supprimer la question « " + question.texte + " » ?\nCette action est définitive.");
        if (!ok) return;

        try {
            let reponse = await fetch(API_URL + "/questions/" + question._id, { method: "DELETE" });
            let resultat = await reponse.json();
            afficherMessage(resultat.message, reponse.ok);
            if (reponse.ok) chargerQuiz();
        } catch (error) {
            afficherMessage("Impossible de joindre le serveur.", false);
        }
    }

    // Publier le brouillon (US07) : il réapparaît chez les étudiants
    elBtnPublier.addEventListener("click", async () => {
        try {
            let reponse = await fetch(API_URL + "/quiz/" + idQuiz + "/publier", { method: "PUT" });
            let resultat = await reponse.json();
            afficherMessage(resultat.message, reponse.ok);
            if (reponse.ok) chargerQuiz();
        } catch (error) {
            afficherMessage("Impossible de joindre le serveur.", false);
        }
    });

    // Modifier un quiz publié : il est d'abord caché aux étudiants (repasse en brouillon)
    elBtnCacher.addEventListener("click", async () => {
        let ok = confirm("Le quiz sera caché aux étudiants pendant la modification.\n" +
                         "Il reviendra quand vous cliquerez sur « Publier ». Continuer ?");
        if (!ok) return;

        try {
            let reponse = await fetch(API_URL + "/quiz/" + idQuiz + "/depublier", { method: "PUT" });
            let resultat = await reponse.json();
            afficherMessage(resultat.message, reponse.ok);
            if (reponse.ok) chargerQuiz();
        } catch (error) {
            afficherMessage("Impossible de joindre le serveur.", false);
        }
    });

    // Supprimer le quiz (US12) : confirmation, puis DELETE, puis retour au tableau de bord
    elBtnSupprimerQuiz.addEventListener("click", async () => {
        let titre = quizActuel ? quizActuel.titre : "ce quiz";
        let ok = confirm("Supprimer le quiz « " + titre + " » ?\n" +
                         "Ses questions et les résultats des étudiants seront aussi supprimés.\n" +
                         "Cette action est définitive.");
        if (!ok) return;

        try {
            let reponse = await fetch(API_URL + "/quiz/" + idQuiz, { method: "DELETE" });
            let resultat = await reponse.json();
            afficherMessage(resultat.message, reponse.ok);
            if (reponse.ok) setTimeout(() => window.location.href = "enseignant.html", 1000);
        } catch (error) {
            afficherMessage("Impossible de joindre le serveur.", false);
        }
    });

    chargerQuiz();
}