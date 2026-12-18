import { act, renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { useAgentIntro } from '../use-agent-intro';

type WithInlineData = typeof window & { agentsManagerData?: unknown };

function setInlineData( value: unknown ): void {
	( window as WithInlineData ).agentsManagerData = value;
}

const submitMessage = vi.fn( () => Promise.resolve() );

function renderIntro( options: { enabled?: boolean; isChatEmpty?: boolean } = {} ) {
	return renderHook( () =>
		useAgentIntro( { enabled: true, isChatEmpty: true, submitMessage, ...options } )
	);
}

describe( 'useAgentIntro', () => {
	beforeEach( () => {
		setInlineData( { agentIntro: { prompt: 'Introduce yourself.' } } );
	} );

	afterEach( () => {
		delete ( window as WithInlineData ).agentsManagerData;
		submitMessage.mockClear();
		vi.restoreAllMocks();
	} );

	it( 'offers the introduction in an empty chat when the host asks for it', () => {
		const { result } = renderIntro();

		expect( result.current.intro ).toEqual(
			expect.objectContaining( {
				heading: 'Meet the WordPress Agent',
				buttonLabel: 'Meet the Agent',
				prompt: 'Introduce yourself.',
			} )
		);
	} );

	it( 'uses the texts the host sends', () => {
		setInlineData( { agentIntro: { heading: 'Hello', buttonLabel: 'Say hi', note: 'Free' } } );

		const { result } = renderIntro();

		expect( result.current.intro ).toEqual(
			expect.objectContaining( { heading: 'Hello', buttonLabel: 'Say hi', note: 'Free' } )
		);
	} );

	it.each( [
		[ 'the chat has messages', { isChatEmpty: false } ],
		[ 'the chat is not the site agent’s', { enabled: false } ],
	] )( 'offers nothing when %s', ( _reason, options ) => {
		const { result } = renderIntro( options );

		expect( result.current.intro ).toBeNull();
	} );

	it( 'offers nothing when the host did not ask for it', () => {
		setInlineData( {} );

		const { result } = renderIntro();

		expect( result.current.intro ).toBeNull();
	} );

	it( 'sends the prompt once and waits for it to reach the chat', () => {
		const { result } = renderIntro();

		act( () => result.current.startIntro() );
		act( () => result.current.startIntro() );

		expect( submitMessage ).toHaveBeenCalledTimes( 1 );
		expect( submitMessage ).toHaveBeenCalledWith( 'Introduce yourself.' );
		expect( result.current.isStarting ).toBe( true );
	} );

	it( 'keeps what the host asked for once the chat has messages, and offers it again in a new chat', () => {
		let isChatEmpty = true;
		const { result, rerender } = renderHook( () =>
			useAgentIntro( { enabled: true, isChatEmpty, submitMessage } )
		);
		act( () => result.current.startIntro() );

		isChatEmpty = false;
		rerender();

		expect( result.current.intro ).toBeNull();
		expect( result.current.requestedIntro ).not.toBeNull();
		expect( result.current.isStarting ).toBe( false );

		isChatEmpty = true;
		rerender();

		expect( result.current.intro ).not.toBeNull();
	} );

	it( 'reads the tour and upgrade links, and drops one that is not a web address', () => {
		setInlineData( {
			agentIntro: { tourUrl: 'javascript:alert(1)', upgradeUrl: 'https://wordpress.com/plans' },
		} );

		const { result } = renderIntro();

		expect( result.current.intro?.tourUrl ).toBeUndefined();
		expect( result.current.intro?.upgradeUrl ).toBe( 'https://wordpress.com/plans' );
	} );

	it( 'offers the introduction again when the message could not be sent', async () => {
		vi.spyOn( console, 'error' ).mockImplementation( () => {} );
		submitMessage.mockRejectedValueOnce( new Error( 'offline' ) );
		const { result } = renderIntro();

		await act( async () => result.current.startIntro() );

		expect( result.current.intro ).not.toBeNull();
		expect( result.current.isStarting ).toBe( false );
	} );
} );
