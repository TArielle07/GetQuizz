/* =========================================================
   PAGE RÉSULTATS DE L'ENSEIGNANT (resultats.html) — US11
   Statistiques globales, puis pour chaque quiz : statistiques,
   étudiants (note, %, bonnes/mauvaises, réussi) et détail des réponses
   ========================================================= */
{
    let elGlobal = document.querySelector("#res-global");
    let elQuiz = document.querySelector("#res-quiz");
    let elVide = document.querySelector("#res-vide");

    // Crée un élément avec une classe et un texte
    function creer(balise, classe, texte) {
        let el = document.createElement(balise);
        if (classe) el.className = classe;
        if (texte !== undefined) el.textContent = texte;
        return el;
    }

    // Une tuile de statistique : grande valeur + libellé
    function tuile(valeur, libelle) {
        let elTuile = creer("div", "stat");
        elTuile.append(creer("p", "stat-valeur", valeur), creer("p", "stat-libelle", libelle));
        return elTuile;
    }

    function tuilesStats(stats) {
        let elStats = creer("div", "stats");
        elStats.append(
            tuile(String(stats.nbEtudiants), "étudiant(s) évalué(s)"),
            tuile(stats.moyenne + " %", "moyenne de la classe"),
            tuile(stats.nbReussis + " / " + stats.nbEtudiants, "réussite(s) (≥ 60 %)"),
            tuile(stats.meilleure + " %", "meilleure note"),
            tuile(stats.plusBasse + " %", "note la plus basse")
        );
        return elStats;
    }

    // Tableau des étudiants d'un quiz, avec le détail des réponses dans <details>
    function tableauEtudiants(tentatives) {
        let elTable = creer("table", "tableau");
        let elTete = creer("thead");
        let elTr = creer("tr");
        ["Étudiant", "Note", "%", "Bonnes", "Mauvaises", "Statut", "Détail des réponses"]
            .forEach(t => elTr.appendChild(creer("th", "", t)));
        elTete.appendChild(elTr);

        let elCorps = creer("tbody");
        tentatives.forEach(t => {
            let elLigne = creer("tr");
            elLigne.append(
                creer("td", "", t.etudiant),
                creer("td", "", t.score + " / " + t.total),
                creer("td", "", t.pourcentage + " %"),
                creer("td", "points-bon", String(t.bonnes)),
                creer("td", "points-faux", String(t.mauvaises))
            );

            let elStatut = creer("td");
            let classe = "pastille " + (t.reussi ? "pastille-reussi" : "pastille-echec");
            elStatut.appendChild(creer("span", classe, t.reussi ? "Réussi" : "Échec"));
            elLigne.appendChild(elStatut);

            // Détail : Q1 = 1 : question → réponse choisie
            let elDetailCase = creer("td");
            let elDetails = creer("details");
            elDetails.appendChild(creer("summary", "", "Voir"));
            let elListe = creer("ol", "res-detail");
            t.details.forEach(d => {
                let elLi = creer("li", d.points === 1 ? "points-bon" : "points-faux");
                elLi.textContent = "Q" + d.numero + " = " + d.points + " — " + d.question +
                    " → " + d.votreReponse +
                    (d.points === 1 ? "" : " (bonne réponse : " + d.bonneReponse + ")");
                elListe.appendChild(elLi);
            });
            elDetails.appendChild(elListe);
            elDetailCase.appendChild(elDetails);
            elLigne.appendChild(elDetailCase);

            elCorps.appendChild(elLigne);
        });

        elTable.append(elTete, elCorps);
        return elTable;
    }

    async function afficherResultats() {
        try {
            let reponse = await fetch(API_URL + "/resultats");
            if (!reponse.ok) throw new Error("Statut " + reponse.status);
            let donnees = await reponse.json();

            if (donnees.global.nbEtudiants === 0) {
                elVide.hidden = false;
            } else {
                // Statistiques de tous les quiz ensemble
                elGlobal.replaceWith(tuilesStats(donnees.global));
            }

            donnees.quiz.forEach(quiz => {
                let elSection = creer("section", "res-section");

                let elEntete = creer("h2", "", quiz.titre + " ");
                elEntete.appendChild(creer("span", "statut " + (quiz.publie ? "statut-publie" : "statut-brouillon"),
                    quiz.publie ? "Publié" : "Brouillon"));
                elSection.appendChild(elEntete);

                if (quiz.tentatives.length === 0) {
                    let elAucun = creer("p", "carte-texte", "Aucun étudiant n'a encore répondu à ce quiz.");
                    elSection.appendChild(elAucun);
                } else {
                    elSection.appendChild(tuilesStats(quiz.stats));

                    // Étudiants ayant réussi le quiz (≥ 60 %)
                    let reussis = quiz.tentatives.filter(t => t.reussi).map(t => t.etudiant);
                    let texteReussis = reussis.length > 0 ? reussis.join(", ") : "aucun étudiant pour le moment";
                    elSection.appendChild(creer("p", "carte-texte", "Ont réussi (≥ 60 %) : " + texteReussis));

                    elSection.appendChild(tableauEtudiants(quiz.tentatives));
                }
                elQuiz.appendChild(elSection);
            });
        } catch (error) {
            console.log("Impossible de charger les résultats :", error);
        }
    }

    afficherResultats();
}