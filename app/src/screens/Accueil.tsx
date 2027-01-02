import { useRef, useState } from 'react';

import { BoutonDoux } from '../components/BoutonDoux';
import { Carte } from '../components/Carte';
import { Case } from '../components/Case';
import { Page } from '../components/Page';
import { type Answer, answers } from '../lib/onboarding';

const LABELS: Record<Answer, string> = {
  start: 'Commencer une tâche',
  time: 'Sentir le temps passer',
  belongings: 'Retrouver mes affaires',
  overload: 'Gérer trop de choses à la fois',
};

/** Hors de la navigation. Ses deux boutons mènent à l'app, que des cases soient cochées ou non. */
export function Accueil({ onLeave }: { onLeave: (chosen: Answer[] | null) => void }) {
  const [ticked, setTicked] = useState<Answer[]>([]);
  const left = useRef(false);
  const leave = (chosen: Answer[] | null) => {
    if (left.current) return;
    left.current = true;
    onLeave(chosen);
  };
  return (
    <Page
      fullScreen
      title="Qu’est-ce qui te coûte le plus ?"
      text="Tu peux cocher ce qui te parle, ou passer."
    >
      <Carte>
        {answers.map((answer) => (
          <Case
            key={answer}
            label={LABELS[answer]}
            checked={ticked.includes(answer)}
            onChange={(checked) =>
              setTicked((all) =>
                answers.filter((one) => (one === answer ? checked : all.includes(one))),
              )
            }
          />
        ))}
      </Carte>
      <BoutonDoux label="Continuer" variant="primary" onPress={() => leave(ticked)} />
      <BoutonDoux label="Je passe cette question" variant="secondary" onPress={() => leave(null)} />
    </Page>
  );
}
