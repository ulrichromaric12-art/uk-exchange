import { LEGAL_ENTITY, WHATSAPP_LINK } from "../config.js";

export default function LegalPage({ kind }) {
  const privacy = kind === "privacy";
  return (
    <article className="page legal">
      <p className="template-note" role="note">
        Modèle à relire par le propriétaire avant publication. Ce texte est un modèle générique,
        marqué là où des informations doivent être complétées. Il ne constitue pas un conseil juridique.
      </p>
      <h1>{privacy ? "Politique de confidentialité" : "Conditions d'utilisation"}</h1>
      <p>Dernière mise à jour du modèle : 1er décembre 2026. Éditeur : {LEGAL_ENTITY.name}.</p>
      {privacy ? <Privacy /> : <Terms />}
    </article>
  );
}

function Privacy() {
  return (
    <>
      <h2>Qui est responsable</h2>
      <p>
        Le responsable du traitement est {LEGAL_ENTITY.name}, {LEGAL_ENTITY.address}.
        Contact : {LEGAL_ENTITY.email}.
      </p>
      <h2>Données collectées</h2>
      <p>Lorsque vous demandez un rachat, l'application enregistre :</p>
      <ul>
        <li>le numéro de téléphone utilisé pour Mobile Money, ou l'adresse e-mail PayPal ;</li>
        <li>le code de la carte cadeau, lorsqu'il s'agit d'une carte et non d'une crypto ;</li>
        <li>le produit, le pays ou la devise de la carte, le montant, le versement en XOF et le moyen de paiement ;</li>
        <li>une référence de transaction et la date de la demande.</li>
      </ul>
      <p>Aucun compte client n'est créé pour une vente. L'espace administration utilise un e-mail et un mot de passe gérés par Supabase Auth.</p>
      <h2>Pourquoi ces données</h2>
      <p>
        Elles servent à vérifier la demande, à vous payer, à assurer le suivi de la référence
        et à limiter la fraude. Le code de carte est nécessaire pour encaisser la carte que vous vendez.
      </p>
      <h2>Qui peut lire le code de carte</h2>
      <p>
        Le code est conservé tel que vous l'avez saisi, car l'opérateur doit pouvoir l'utiliser.
        La base est configurée pour que seules les personnes authentifiées et inscrites comme administrateurs
        puissent le lire. Dans l'interface, il est masqué et s'affiche seulement après un clic.
      </p>
      <h2>Destinataires et hébergement</h2>
      <p>
        Les données sont hébergées dans Supabase (base de données et authentification) et l'application
        est servie par Vercel. Ces prestataires peuvent traiter les données pour le compte de {LEGAL_ENTITY.name}.
        Les cours crypto sont demandés à CoinGecko sans y envoyer vos coordonnées ni vos codes.
        Les données ne sont pas vendues.
      </p>
      <p>
        [À compléter : pays d'hébergement effectif et, s'il y a un transfert hors de votre pays,
        la garantie utilisée.]
      </p>
      <h2>Durée</h2>
      <p>
        Les demandes sont conservées le temps du paiement et de la preuve de l'opération.
        [À compléter : durée précise, par exemple 5 ans pour les pièces comptables, puis suppression.]
      </p>
      <h2>Vos droits</h2>
      <p>
        Selon le droit applicable, vous pouvez demander l'accès, la rectification ou l'effacement
        de vos données, ou vous opposer à un traitement. Écrivez à {LEGAL_ENTITY.email}.
        Vous pouvez aussi saisir l'autorité de protection des données compétente.
        [À compléter : nom de l'autorité.]
      </p>
      {WHATSAPP_LINK ? (
        <p>
          Support WhatsApp : <a href={WHATSAPP_LINK}>ouvrir la conversation</a>.
        </p>
      ) : null}
      <h2>Public concerné</h2>
      <p>Le service s'adresse à des personnes majeures. Il n'est pas destiné aux enfants.</p>
    </>
  );
}

function Terms() {
  return (
    <>
      <h2>Objet</h2>
      <p>
        {LEGAL_ENTITY.name} propose le rachat de cartes cadeaux et de certaines cryptomonnaies
        contre des francs CFA (XOF), versés par Mobile Money ou PayPal.
      </p>
      <h2>Déclaration de l'utilisateur</h2>
      <p>
        Vous déclarez être majeur et titulaire légitime de la carte ou des cryptos proposées.
        Vous ne devez pas soumettre une carte volée, déjà utilisée, ou des fonds d'origine illicite.
      </p>
      <h2>Taux et validation</h2>
      <p>
        Le taux affiché est indicatif jusqu'à la validation de la demande. Le versement retenu
        est celui confirmé au moment de l'envoi, exprimé en XOF. Pour les cryptos, vous indiquez
        une quantité : le taux est un nombre de XOF pour 1 unité. S'il existe un taux enregistré
        par l'opérateur, c'est celui-là qui s'applique. Sinon, le cours CoinGecko contre le XOF
        est utilisé et marqué comme cours en direct.
      </p>
      <p>
        Une demande peut être refusée, par exemple si le code est invalide ou si le cours a trop varié.
        Le délai affiché sur l'accueil est indicatif et ne constitue pas une garantie.
      </p>
      <h2>Cartes et cryptos</h2>
      <p>
        Pour une carte, vous transmettez le code dans le formulaire. Pour une crypto, l'adresse
        de dépôt vous est communiquée après validation : n'envoyez rien avant cette confirmation.
      </p>
      <h2>Paiement</h2>
      <p>
        Le versement est fait sur le numéro de téléphone ou l'e-mail PayPal que vous indiquez.
        Vérifiez-les avant de confirmer. {LEGAL_ENTITY.name} n'est pas responsable d'un envoi
        vers des coordonnées saisies par erreur.
      </p>
      <h2>Responsabilité</h2>
      <p>
        [Modèle à adapter.] La responsabilité de {LEGAL_ENTITY.name}, lorsqu'elle est engagée,
        est limitée au montant de la transaction concernée, sauf faute lourde ou disposition légale impérative.
      </p>
      <h2>Droit applicable</h2>
      <p>[À compléter : droit applicable et juridiction compétente.]</p>
      <h2>Contact</h2>
      <p>
        {LEGAL_ENTITY.name}, {LEGAL_ENTITY.address}, {LEGAL_ENTITY.email}.
      </p>
    </>
  );
}
