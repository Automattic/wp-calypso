import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { AgentIntro, AgentIntroStart, AgentIntroUpgrade } from '../agent-intro';

const INTRO = {
	heading: 'Meet the WordPress Agent',
	description: 'It can look at your site.',
	buttonLabel: 'Meet the Agent',
	note: 'The introduction is free.',
	prompt: 'Introduce yourself.',
	upgradeDescription: 'Upgrade to keep working with it.',
	upgradeLabel: 'Upgrade to keep chatting',
	upgradeNote: 'Included in every paid plan.',
};

describe( 'AgentIntro', () => {
	it( 'describes the agent', () => {
		render( <AgentIntro intro={ INTRO } /> );

		expect( screen.getByText( 'It can look at your site.' ) ).toBeInTheDocument();
	} );
} );

describe( 'AgentIntroStart', () => {
	it( 'starts the introduction from its button, over its terms', async () => {
		const onStart = vi.fn();
		render( <AgentIntroStart intro={ INTRO } onStart={ onStart } /> );

		await userEvent.click( screen.getByRole( 'button', { name: 'Meet the Agent' } ) );

		expect( onStart ).toHaveBeenCalledTimes( 1 );
		expect( screen.getByText( 'The introduction is free.' ) ).toBeInTheDocument();
		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
	} );

	it( 'links to the tour when the host sends one', () => {
		render(
			<AgentIntroStart
				intro={ { ...INTRO, tourUrl: 'https://example.com/tour' } }
				onStart={ vi.fn() }
			/>
		);

		expect( screen.getByRole( 'link', { name: /Watch the full tour/ } ) ).toHaveAttribute(
			'href',
			'https://example.com/tour'
		);
	} );

	it( 'does not start while a turn is running', async () => {
		const onStart = vi.fn();
		render( <AgentIntroStart intro={ INTRO } busy onStart={ onStart } /> );

		await userEvent.click( screen.getByRole( 'button', { name: 'Meet the Agent' } ) );

		expect( onStart ).not.toHaveBeenCalled();
	} );
} );

describe( 'AgentIntroUpgrade', () => {
	it( 'links to the upgrade', () => {
		render( <AgentIntroUpgrade intro={ INTRO } upgradeUrl="https://wordpress.com/plans" /> );

		expect( screen.getByRole( 'link', { name: 'Upgrade to keep chatting' } ) ).toHaveAttribute(
			'href',
			'https://wordpress.com/plans'
		);
		expect( screen.getByText( 'Included in every paid plan.' ) ).toBeInTheDocument();
	} );
} );
