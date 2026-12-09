/* =========================================================
   PAGE RÉSULTAT DE L'ÉTUDIANT (confirmation.html?quiz=...) — US10
   Note globale, pourcentage et détail des points par question
   ========================================================= */
{
    let idQuiz = new URLSearchParams(window.location.search).get("quiz");

    async function afficherResultat() {
        try {
            let reponse = await fetch(API_URL + "/etudiant/quiz/" + idQuiz + "/resultat");
            let resultat = await reponse.json();

            if (!reponse.ok) {
                document.querySelector("#conf-message").textContent = resultat.message || "Résultat introuvable.";
                return;
            }

            document.querySelector("#conf-titre").textContent = resultat.titre;
            document.querySelector("#conf-score").textContent =
                "Note : " + resultat.score + " / " + resultat.total + " (" + resultat.pourcentage + " %)";

            // Réussi à partir de 60 %
            let elStatut = document.querySelector("#conf-statut");
            elStatut.textContent = resultat.reussi ? "Réussi" : "Échec";
            elStatut.className = "pastille " + (resultat.reussi ? "pastille-reussi" : "pastille-echec");
            elStatut.hidden = false;

            // Une ligne par question : Q1 = 1, Q2 = 0...
            let elLignes = document.querySelector("#conf-lignes");
            resultat.details.forEach(d => {
                let elTr = document.createElement("tr");

                let elQuestion = document.createElement("td");
                elQuestion.textContent = "Q" + d.numero + ". " + d.question;

                let elReponse = document.createElement("td");
                elReponse.textContent = d.votreReponse;

                let elPoints = document.createElement("td");
                elPoints.textContent = "Q" + d.numero + " = " + d.points;
                elPoints.className = d.points === 1 ? "points-bon" : "points-faux";

                elTr.append(elQuestion, elReponse, elPoints);
                elLignes.appendChild(elTr);
            });
            document.querySelector("#conf-detail").hidden = false;

        } catch (error) {
            document.querySelector("#conf-message").textContent = "Impossible de charger le résultat.";
        }
    }

    afficherResultat();
}