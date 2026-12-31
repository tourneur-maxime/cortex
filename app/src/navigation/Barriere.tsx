import { Component, type ReactNode } from 'react';

import { BoutonDoux } from '../components/BoutonDoux';
import { Page } from '../components/Page';

type Props = { onError: () => void; children: (restarted: boolean) => ReactNode };
type State = { crashed: boolean; restarted: boolean };

/**
 * Première erreur de rendu : repart de zéro, sans rien demander. La suivante montre une page neutre,
 * sinon un écran cassé redémarrerait en boucle.
 */
export class Barriere extends Component<Props, State> {
  override state: State = { crashed: false, restarted: false };

  static getDerivedStateFromError(): Partial<State> {
    return { crashed: true };
  }

  override componentDidCatch() {
    this.props.onError();
    if (!this.state.restarted) this.restart();
  }

  restart = () => this.setState({ crashed: false, restarted: true });

  override render() {
    const { crashed, restarted } = this.state;
    if (!crashed) return this.props.children(restarted);
    if (!restarted) return null;
    return (
      <Page fullScreen title="Petite pause" text="Cet écran a eu un souci. Tes données sont là.">
        <BoutonDoux label="Revenir à Aujourd’hui" onPress={this.restart} />
      </Page>
    );
  }
}
