import { pairs, spacing, touchTarget, typography } from '@cortex/design-tokens';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import { useStore } from 'zustand';

import { Anneau } from '../components/Anneau';
import { BoutonDoux } from '../components/BoutonDoux';
import { Carte } from '../components/Carte';
import { Case } from '../components/Case';
import { ChampTexte } from '../components/ChampTexte';
import { Page } from '../components/Page';
import { Pilule } from '../components/Pilule';
import { hasMore } from '../lib/draft';
import { isBlank } from '../lib/lines';
import { MAX_ESTIMATE_MIN, toEstimate } from '../lib/timer';
import { type stepsDraft, useNames, useTaskDetail } from '../lib/useTaskDetail';
import { type Ring, useRing } from '../lib/useTimer';
import { detailClosed } from '../lib/useToday';
import type { Mark } from '../lib/writes';
import type { StackProps } from '../navigation/routes';

const TEXT = {
  waiting: 'Ta tâche arrive.',
  slow: 'Ta tâche prend son temps. Tu peux revenir plus tard.',
  refused: 'Ta tâche n’a pas pu s’afficher. Rien n’a été effacé.',
  gone: 'Cette tâche n’est plus ici.',
  open: 'Tu peux t’arrêter quand tu veux.',
  done: 'Tu l’as faite.',
  dropped: 'Tu l’as laissée de côté.',
};
const SLOW = 'L’enregistrement prend son temps.';
const NOT_CHANGED =
  'Ce changement n’a pas pu s’enregistrer. Ta tâche n’a pas bougé depuis ton appui.';
const NOT_CHANGED_BUT = 'Un changement n’a pas pu s’enregistrer. Voici ta tâche telle qu’elle est.';
const NOT_REMOVED = 'La suppression n’a pas pu se faire. Ta tâche est toujours là.';
const NO_STEP = 'Pas encore d’étape. La première peut être toute petite.';
// Parle de la case : reste vrai si l'étape est déplacée ou renommée, avant ou après.
const notTicked = (step: string) =>
  `« ${step} » : l’enregistrement n’a pas pu se faire. La case n’a pas changé.`;
const CHOOSE = 'Touche une étape pour la changer.';
const TAKE = 'Retirer cette étape ? Ce sera définitif.';
const NOT_MOVED = 'L’ordre n’a pas pu s’enregistrer. Tes étapes n’ont pas bougé.';
const NOT_TAKEN = 'L’étape n’a pas pu partir. Elle est toujours là.';
const NOT_NAMED = 'Le nom n’a pas pu s’enregistrer. Ton texte est encore dans le champ.';
// Le champ n'est à l'écran que si l'étape est choisie.
const stepNotNamed = (step: string) =>
  `« ${step} » : le nouveau nom n’a pas pu s’enregistrer. Ton texte est gardé.`;
const SAVE_NAME = 'J’enregistre le nouveau nom';
const KEEP_NAME = 'Je garde ce nom';
const START = 'Je lance le chrono';
const STOP = 'J’arrête le chrono';
/** Le même geste, quand l'anneau est là : relancer le reprend au même point (QUESTIONS.md 57). */
const PAUSE = 'Je fais une pause';
const FINISH = 'C’est fait';
const DISCARD = 'Ne pas le compter';
const RUNS = 'Le chrono tourne.';
const RUNS_BACK = `${RUNS} L’heure du téléphone a reculé.`;
const IDLE = 'Le chrono est arrêté.';
const runsOn = (title: string) =>
  `Le chrono tourne sur « ${title} ». Lancé ici, il s’arrête là-bas.`;
const plural = (count: number) => (count > 1 ? 's' : '');
const REACHED = 'La durée prévue est atteinte.';
const reachedAt = (minutes: number) => `${minutes} min passée${plural(minutes)}. ${REACHED}`;
/** Plus longue que tout ce que l'anneau dira jusqu'à 99 999 min passées, mot pour mot. */
const LONGEST = reachedAt(888_888);
/** À voix haute, à 80 % puis à 100 % du temps prévu. */
const CROSSED = ['', 'Tu approches de la durée prévue.', REACHED];
const COUNTED_BACK = 'L’heure du téléphone a reculé. Ce temps n’est pas compté.';
const DISCARDED = 'Le temps de cet arrêt ne compte plus.';
const UNSAVED = {
  start: 'Le chrono n’a pas pu démarrer sur cette tâche.',
  stop: 'Le chrono n’a pas pu s’arrêter. Il tourne toujours.',
  discard: 'Le temps de cet arrêt n’a pas pu s’enlever. Il compte toujours.',
};
// Sans espace dans le nombre : il se tape comme il s'affiche.
const ACCEPTED = `De 1 à ${MAX_ESTIMATE_MIN} minutes, avec des chiffres seulement.`;
const ERASED = 'Durée prévue effacée.';
// Pour la fixer, la changer ou l'effacer.
const NOT_PLANNED = 'Ce changement de durée n’a pas pu s’enregistrer.';
const ADDED = {
  saved: 'C’est ajouté.',
  more: 'C’est ajouté. La suite est encore dans le champ.',
  slow: 'L’enregistrement prend son temps. Voici ton texte en attendant.',
  refused: 'Tes étapes n’ont pas pu s’enregistrer. Le texte est revenu dans le champ.',
};

const notDone = ({ what, title }: { what: string | undefined; title: string }) =>
  what === 'order' ? NOT_MOVED : what === 'taking' ? NOT_TAKEN : stepNotNamed(title);

const question = (steps: number) => {
  const and = steps === 0 ? '' : steps === 1 ? ' et son étape' : ` et ses ${steps} étapes`;
  return `Supprimer cette tâche${and} ? Ce sera définitif.`;
};

/** Une tâche, son statut, ses étapes, son chrono, sa durée prévue, sa suppression. Les défaillances : `useTaskDetail`. */
export function TaskDetail(props: StackProps<'TaskDetail'>) {
  // Une autre tâche sur le même écran repart de zéro : une confirmation ouverte ne la viserait pas.
  return <Detail key={props.route.params.taskId} {...props} />;
}

function Detail({ navigation, route }: StackProps<'TaskDetail'>) {
  const detail = useTaskDetail(route.params.taskId);
  const { state, task, steps, removal, busy, confirm, setStatus } = detail;
  const text = TEXT[state];

  // Le bouton touché a disparu : rien d'autre ne dit ce que la tâche est devenue.
  useSaid(text);

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // Un second toucher, ou une réponse tardive, l'écran déjà quitté, ne demande pas un second retour.
  const leave = () => {
    if (!mounted.current || !navigation.isFocused()) return;
    detailClosed();
    navigation.goBack();
  };
  const remove = async () => {
    if (await detail.remove()) leave();
  };

  return (
    <Page fullScreen title={task?.title ?? 'Une tâche'} text={text}>
      {/* En premier : il ne bouge pas quand les autres boutons changent. */}
      <BoutonDoux label="Revenir" onPress={leave} />
      {state === 'refused' && <BoutonDoux label="Réessayer" onPress={() => void detail.read()} />}
      {task && (
        <Contenu>
          {task.status === 'open' ? (
            <>
              <BoutonDoux
                variant="primary"
                label={FINISH}
                disabled={busy}
                onPress={() => void setStatus('done')}
              />
              <BoutonDoux
                variant="secondary"
                label="Je la laisse de côté"
                disabled={busy}
                onPress={() => void setStatus('dropped')}
              />
            </>
          ) : (
            <BoutonDoux
              label="Je la reprends"
              disabled={busy}
              onPress={() => void setStatus('open')}
            />
          )}
          <Statut detail={detail} />
          {steps.length === 0 ? (
            <Text style={styles.avis}>{NO_STEP}</Text>
          ) : (
            <>
              <BoutonDoux
                label={detail.changing ? 'J’ai fini de changer' : 'Changer les étapes'}
                onPress={() => detail.change(!detail.changing)}
              />
              {detail.changing && <Avis text={CHOOSE} />}
              <Carte>
                {steps.map(({ id, title, checked }) =>
                  detail.changing ? (
                    <Pilule
                      key={id}
                      label={title}
                      selected={id === detail.chosen}
                      onPress={() => detail.choose(id)}
                    />
                  ) : (
                    <Case
                      key={id}
                      label={title}
                      checked={checked}
                      onChange={(done) => void detail.check(id, done)}
                    />
                  ),
                )}
              </Carte>
            </>
          )}
          {detail.changing && <Outils detail={detail} />}
          {/* Sous la liste et ses boutons : plus haut, ces textes les pousseraient sous le doigt. */}
          {detail.slow && <Avis text={SLOW} />}
          {detail.unchanged && <Avis text={notDone(detail.unchanged)} />}
          {detail.unticked.map(({ id, title }) => (
            <Avis key={id} text={notTicked(title)} />
          ))}
          <Chrono detail={detail} />
          <Duree detail={detail} />
          <Ajout draft={detail.draft} busy={busy} onAdd={() => void detail.addSteps()} />
          <Nom
            detail={detail}
            field={detail.taskName}
            of="la tâche"
            button="Renommer cette tâche"
            disabled={busy}
          />
          <Suite mark={detail.naming} refused={NOT_NAMED} />
          {detail.confirming ? (
            <>
              {/* La phrase prend la place du bouton touché, les deux réponses viennent dessous. */}
              <Avis text={question(steps.length)} />
              <BoutonDoux label="Je la garde" disabled={busy} onPress={() => confirm(false)} />
              <BoutonDoux
                variant="secondary"
                label="Je la supprime"
                disabled={busy}
                onPress={() => void remove()}
              />
            </>
          ) : (
            <BoutonDoux
              variant="secondary"
              label="Supprimer cette tâche"
              disabled={busy}
              onPress={() => confirm(true)}
            />
          )}
          <Suite mark={removal} refused={NOT_REMOVED} />
        </Contenu>
      )}
    </Page>
  );
}

/** Toujours là dans le mode, inactifs sans étape choisie : choisir ne déplace rien, sauf un champ de nom resté ouvert. */
function Outils({ detail }: { detail: ReturnType<typeof useTaskDetail> }) {
  const { busy, chosen, move, ask } = detail;
  return (
    <>
      <BoutonDoux label="Monter" disabled={busy || detail.first} onPress={() => void move('up')} />
      <BoutonDoux
        label="Descendre"
        disabled={busy || detail.last}
        onPress={() => void move('down')}
      />
      <Nom
        detail={detail}
        field={detail.stepName}
        of="l’étape"
        button="Renommer"
        disabled={busy || chosen === undefined}
      />
      {detail.asking ? (
        <>
          <Avis text={TAKE} />
          <BoutonDoux label="Je la garde" disabled={busy} onPress={() => ask(false)} />
          <BoutonDoux
            variant="secondary"
            label="Je la retire"
            disabled={busy}
            onPress={() => void detail.take()}
          />
        </>
      ) : (
        <BoutonDoux
          variant="secondary"
          label="Retirer"
          disabled={busy || chosen === undefined}
          onPress={() => ask(true)}
        />
      )}
    </>
  );
}

/** Sous la liste : il ne pousse aucune case (QUESTIONS.md 39 et 45). */
function Chrono({ detail }: { detail: ReturnType<typeof useTaskDetail> }) {
  const { timer, task, busy, time } = detail;
  const { running, minutes, clockBack, other, spent, stop, discarded, unsaved } = timer;
  const which =
    stop?.of !== undefined
      ? `Le chrono de « ${stop.of} » est arrêté. `
      : running
        ? 'Arrêt précédent. '
        : '';
  const kept = stop
    ? which + (stop.clockBack ? COUNTED_BACK : `Temps gardé : ${stop.minutes} min.`)
    : discarded && DISCARDED;
  // Pas le temps qui court : il se lit quand on le parcourt, il ne s'annonce pas chaque minute.
  useSaid([running && RUNS, kept].filter(Boolean).join(' '));
  const now = clockBack ? RUNS_BACK : `Le chrono tourne : ${minutes} min.`;
  return (
    <>
      {task?.status === 'open' && (
        <>
          <BoutonDoux
            label={timer.ring ? PAUSE : running ? STOP : START}
            disabled={busy}
            onPress={() => void time(running ? 'stop' : 'start')}
          />
          {timer.ring ? (
            <>
              <Minuteur key={timer.ring.startedAt} ring={timer.ring} />
              <BoutonDoux
                variant="primary"
                label={FINISH}
                accessibilityLabel={`${FINISH} : ${task.title}`}
                disabled={busy}
                onPress={() => void detail.finish()}
              />
              <Statut detail={detail} repeated />
            </>
          ) : (
            <Text style={styles.avis}>
              {running ? now : other === undefined ? IDLE : runsOn(other)}
            </Text>
          )}
        </>
      )}
      {spent !== undefined && (
        <Text style={styles.avis}>
          {`${running ? 'Temps passé avant' : 'Temps passé'} : ${spent} min.`}
        </Text>
      )}
      {kept && <Text style={styles.avis}>{kept}</Text>}
      {stop?.removable && (
        <BoutonDoux
          variant="secondary"
          label={DISCARD}
          disabled={busy}
          onPress={() => void time('discard')}
        />
      )}
      <Suite mark={timer.mark} refused={unsaved ? UNSAVED[unsaved] : ''} />
    </>
  );
}

/** La dernière étape franchie de la séance. Hors de React : un écran rouvert ne la redit pas. */
let crossed = { session: '', stage: 0 };

/** L'anneau et sa phrase. À part : il se redessine seul. Il garde sa hauteur (`LONGEST`), rien ne bouge dessous. */
function Minuteur({ ring }: { ring: Ring }) {
  const { left, stage, minutes } = useRing(ring);
  const here = useRef(false);
  const session = ring.startedAt;
  useEffect(() => {
    const last = crossed.session === session ? crossed.stage : 0;
    crossed = { session, stage: Math.max(last, stage) };
    // Ce qui était franchi à l'arrivée ne se dit pas, ce qui l'est de nouveau non plus.
    if (here.current && stage > last) AccessibilityInfo.announceForAccessibility(CROSSED[stage]!);
    here.current = true;
  }, [session, stage]);
  const reached = stage === 2;
  const text = reached ? reachedAt(minutes) : `Il reste ${minutes} min sur ${ring.planned}.`;
  return (
    <>
      <Anneau
        progress={left}
        ending={stage > 0}
        label={text}
        // Trois chiffres et « min » dépasseraient `ring.centerWidth` en gros caractères (QUESTIONS.md 10).
        title={minutes < 100 ? `${minutes} min` : `${minutes}`}
        caption={(reached ? 'passée' : 'restante') + plural(minutes)}
      />
      {/* L'anneau la dit déjà. */}
      <View aria-hidden>
        <Pile text={text} instead={LONGEST} />
      </View>
    </>
  );
}

/**
 * À côté du temps passé. Seul l'anneau les compare, pendant que le chrono tourne ; au repos, jamais : choix de
 * la session (PLAN.md, « Conception de B4 »), adossé à AGENTS.md, 5. À part : taper ne redessine pas la tâche.
 */
function Duree({ detail }: { detail: ReturnType<typeof useTaskDetail> }) {
  const { task, busy, estimateField: field } = detail;
  const text = useNames((names) => names[field]);
  const planned = task?.estimated_min == null ? '' : `Durée prévue : ${task.estimated_min} min.`;
  const accepted = text !== undefined && toEstimate(text) !== undefined;
  useSaid(planned, ERASED);
  // Déjà à l'écran : dit quand la saisie cesse d'être acceptée, le bouton devient inactif.
  useSaid(accepted || isBlank(text ?? '') ? '' : ACCEPTED);
  return (
    <>
      {planned !== '' && <Text style={styles.avis}>{planned}</Text>}
      {text === undefined ? (
        <BoutonDoux
          label={planned ? 'Changer la durée prévue' : 'Ajouter une durée prévue'}
          disabled={busy}
          onPress={() => detail.openName(field)}
        />
      ) : (
        <>
          <ChampTexte
            numeric
            label="Durée prévue, en minutes"
            value={text}
            onChange={(next) => detail.typeName(field, next)}
          />
          <Text style={styles.avis}>{ACCEPTED}</Text>
          <BoutonDoux
            label="J’enregistre cette durée"
            disabled={busy || !accepted}
            onPress={() => void detail.saveEstimate()}
          />
          <BoutonDoux
            variant="secondary"
            label="Je ne change rien"
            accessibilityLabel="Je ne change rien à la durée prévue"
            disabled={busy}
            onPress={() => detail.keepName(field)}
          />
          {planned !== '' && (
            <BoutonDoux
              variant="secondary"
              label="J’efface la durée prévue"
              disabled={busy}
              onPress={() => void detail.clearEstimate()}
            />
          )}
        </>
      )}
      <Suite mark={detail.estimating} refused={NOT_PLANNED} />
    </>
  );
}

/** Ne rétrécit jamais : page défilée en bas, elle glisserait, et une case arriverait sous le doigt. */
function Contenu({ children }: { children: ReactNode }) {
  const [tallest, setTallest] = useState(0);
  return (
    <View
      style={[styles.content, { minHeight: tallest }]}
      onLayout={({ nativeEvent: { layout } }) =>
        setTallest((height) => Math.max(height, layout.height))
      }
    >
      {children}
    </View>
  );
}

type NomProps = {
  detail: ReturnType<typeof useTaskDetail>;
  /** Sa clé dans `useNames`. */
  field: string;
  of: string;
  button: string;
  disabled: boolean;
};
/** « Renommer », ou le champ à sa place. À part : taper une lettre ne redessine pas la tâche. */
function Nom({ detail, field, of, button, disabled }: NomProps) {
  const text = useNames((names) => names[field]);
  if (text === undefined)
    return <BoutonDoux label={button} disabled={disabled} onPress={() => detail.openName(field)} />;
  return (
    <>
      <ChampTexte
        label={`Nouveau nom de ${of}`}
        value={text}
        onChange={(next) => detail.typeName(field, next)}
      />
      <BoutonDoux
        label={SAVE_NAME}
        accessibilityLabel={`${SAVE_NAME} de ${of}`}
        disabled={disabled || isBlank(text)}
        onPress={() => void detail.saveName(field)}
      />
      <BoutonDoux
        variant="secondary"
        label={KEEP_NAME}
        accessibilityLabel={`${KEEP_NAME} pour ${of}`}
        disabled={disabled}
        onPress={() => detail.keepName(field)}
      />
    </>
  );
}

type AjoutProps = { draft: ReturnType<typeof stepsDraft>; busy: boolean; onAdd: () => void };
/** À part : taper une lettre ne redessine pas la tâche. */
function Ajout({ draft, busy, onAdd }: AjoutProps) {
  const typing = useStore(draft);
  const { text, sent, notice, write } = typing;
  return (
    <>
      <ChampTexte
        label="Ajouter des étapes"
        placeholder="Une étape par ligne"
        value={text}
        onChange={write}
      />
      <BoutonDoux label="J’ajoute ces étapes" disabled={busy || isBlank(text)} onPress={onAdd} />
      {notice && <Avis key={notice} text={ADDED[hasMore(typing) ? 'more' : notice]} />}
      {notice === 'slow' && (
        <Carte variant="dotted">
          <Text selectable style={styles.onCard}>
            {sent}
          </Text>
        </Carte>
      )}
    </>
  );
}

type StatutProps = { detail: ReturnType<typeof useTaskDetail>; repeated?: boolean };
/** Ce que devient un changement de statut. `repeated` : sous l'anneau, d'où le haut ne se voit pas. */
function Statut({ detail, repeated }: StatutProps) {
  const [refused, instead] = detail.moved
    ? [NOT_CHANGED_BUT, NOT_CHANGED]
    : [NOT_CHANGED, NOT_CHANGED_BUT];
  return <Suite mark={detail.status} refused={refused} instead={instead} silent={repeated} />;
}

type SuiteProps = { mark: Mark | undefined; refused: string; instead?: string; silent?: boolean };
/** Ce qu'une écriture devient, sous son bouton. */
function Suite({ mark, refused, ...others }: SuiteProps) {
  if (mark === 'slow') return <Avis key={mark} text={SLOW} silent={others.silent} />;
  return mark === 'refused' && <Avis key={mark} text={refused} {...others} />;
}

/** Lit à voix haute ce qui change, pas ce qui est là à l'arrivée. `gone` : ce qui se dit quand le texte s'en va. */
function useSaid(text: string, gone = '') {
  const said = useRef(text);
  useEffect(() => {
    const now = text || gone;
    if (now && said.current !== text) AccessibilityInfo.announceForAccessibility(now);
    said.current = text;
  }, [text, gone]);
}

type AvisProps = { text: string; instead?: string; silent?: boolean };
/** Lu aussi à voix haute à son arrivée, sauf `silent`. `instead` peut le remplacer : la place est déjà celle du plus haut. */
function Avis({ text, instead, silent = false }: AvisProps) {
  useEffect(() => {
    if (!silent) AccessibilityInfo.announceForAccessibility(text);
  }, [text, silent]);
  if (instead === undefined) return <Text style={styles.avis}>{text}</Text>;
  return <Pile text={text} instead={instead} />;
}

/** `text`, à la hauteur du plus haut des deux. */
function Pile({ text, instead }: { text: string; instead: string }) {
  return (
    <View style={styles.pile}>
      <Text style={[styles.avis, styles.layer]}>{text}</Text>
      <View aria-hidden style={[styles.layer, styles.hidden]}>
        <Text style={styles.avis}>{instead}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg },
  // Deux textes l'un sur l'autre : la ligne prend la hauteur du plus haut.
  pile: { flexDirection: 'row' },
  layer: { width: '100%' },
  hidden: { marginLeft: '-100%', opacity: 0 },
  onCard: { ...typography.body, color: pairs.card.text },
  // Aussi haut qu'un bouton, même sur une ligne : rien d'actif n'arrive sous le doigt.
  avis: {
    ...typography.body,
    ...touchTarget,
    paddingVertical: spacing.sm,
    color: pairs.page.text,
  },
});
