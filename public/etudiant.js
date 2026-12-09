/* =========================================================
   PAGE ÉTUDIANT (etudiant.html) — liste des quiz publiés
   Sprint 4 : un quiz déjà fait affiche la note et un bouton désactivé
   Les accolades { } gardent les variables de cette page
   séparées de celles de script.js
   ========================================================= */
{
    let elListe = document.querySelector("#etu-quiz-list");
    let elVide = document.querySelector("#etu-quiz-empty");

    // Demande au serveur les quiz PUBLIÉS et crée une carte par quiz
    async function afficherQuizEtudiant() {
        try {
            let reponse = await fetch(API_URL + "/etudiant/quiz");
            if (!reponse.ok) throw new Error("Statut " + reponse.status);
            let listeQuiz = await reponse.json();

            // Aucun quiz : on laisse le message "Aucun quiz disponible"
            if (listeQuiz.length === 0) return;

            elVide.style.display = "none";
            elListe.hidden = false;

            listeQuiz.forEach(quiz => {
                let elCarte = document.createElement("article");
                elCarte.className = "carte " + (quiz.dejaFait ? "carte-rose-clair" : "carte-turquoise");

                let elTitre = document.createElement("h2");
                elTitre.textContent = quiz.titre;

                let elDescription = document.createElement("p");
                elDescription.className = "carte-texte";
                elDescription.textContent = quiz.description || "Pas de description";

                let elDetails = document.createElement("p");
                elDetails.className = "carte-texte";
                elDetails.textContent = [quiz.theme, quiz.difficulte].filter(Boolean).join(" · ");

                elCarte.append(elTitre, elDescription, elDetails);

                if (quiz.dejaFait) {
                    // Déjà fait : la note + un bouton « Répondre » désactivé
                    let elNote = document.createElement("p");
                    elNote.className = "carte-texte note-quiz";
                    elNote.textContent = "Votre note : " + quiz.score + " / " + quiz.total +
                        " (" + quiz.pourcentage + " %)";

                    let elDesactive = document.createElement("button");
                    elDesactive.type = "button";
                    elDesactive.className = "bouton bouton-blanc";
                    elDesactive.textContent = "Déjà complété";
                    elDesactive.disabled = true;

                    let elVoir = document.createElement("a");
                    elVoir.className = "lien-resultat";
                    elVoir.href = "confirmation.html?quiz=" + quiz._id;
                    elVoir.textContent = "Voir mon résultat";

                    elCarte.append(elNote, elDesactive, elVoir);
                } else {
                    // Pas encore fait : le bouton ouvre la page publique du quiz
                    let elRepondre = document.createElement("a");
                    elRepondre.className = "bouton bouton-blanc";
                    elRepondre.href = "quiz.html?id=" + quiz._id;
                    elRepondre.textContent = "Répondre";
                    elCarte.append(elRepondre);
                }

                elListe.appendChild(elCarte);
            });
        } catch (error) {
            console.log("Impossible de charger les quiz :", error);
        }
    }

    afficherQuizEtudiant();
}