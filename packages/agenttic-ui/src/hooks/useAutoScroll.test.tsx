// @vitest-environment jsdom
import { act, type RefObject } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAutoScroll } from './useAutoScroll';
import type { Message } from '../types';

( globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean } ).IS_REACT_ACT_ENVIRONMENT = true;

// jsdom has no layout, so the tests give each message and the list a fixed height.
const MESSAGE_HEIGHT = 100;
const LIST_HEIGHT = 200;

function message( id: string, role: Message[ 'role' ] ): Message {
	return {
		id,
		role,
		content: [ { type: 'text', text: id } ],
		timestamp: 0,
		archived: false,
		showIcon: false,
	};
}

const history = [
	message( 'user-1', 'user' ),
	message( 'agent-1', 'agent' ),
	message( 'user-2', 'user' ),
	message( 'agent-2', 'agent' ),
	message( 'user-3', 'user' ),
	message( 'agent-3', 'agent' ),
];

// A scroll container that keeps `scrollTop` within its content, as a browser does.
function createList(): HTMLDivElement {
	const list = document.createElement( 'div' );
	let scrollTop = 0;

	Object.defineProperties( list, {
		clientHeight: { value: LIST_HEIGHT },
		scrollHeight: { get: () => list.children.length * MESSAGE_HEIGHT },
		scrollTop: {
			get: () => scrollTop,
			set: ( value: number ) => {
				scrollTop = Math.max( 0, Math.min( value, list.scrollHeight - list.clientHeight ) );
			},
		},
		scrollTo: {
			value: ( { top = 0 }: ScrollToOptions ) => {
				list.scrollTop = top;
			},
		},
	} );

	return list;
}

function Probe( {
	scrollAreaRef,
	messages,
}: {
	scrollAreaRef: RefObject< HTMLDivElement | null >;
	messages: Message[];
} ) {
	useAutoScroll( { scrollAreaRef, visibleMessages: messages } );
	return null;
}

describe( 'useAutoScroll', () => {
	let list: HTMLDivElement;
	let scrollAreaRef: RefObject< HTMLDivElement | null >;
	let container: HTMLDivElement;
	let root: Root;
	let frames: Map< number, FrameRequestCallback >;

	beforeEach( () => {
		list = createList();
		scrollAreaRef = { current: list };
		container = document.createElement( 'div' );
		document.body.append( list, container );
		root = createRoot( container );

		frames = new Map();
		let lastFrameId = 0;
		vi.stubGlobal( 'requestAnimationFrame', ( callback: FrameRequestCallback ) => {
			frames.set( ++lastFrameId, callback );
			return lastFrameId;
		} );
		vi.stubGlobal( 'cancelAnimationFrame', ( id: number ) => frames.delete( id ) );
	} );

	afterEach( async () => {
		await act( async () => {
			root.unmount();
		} );
		list.remove();
		container.remove();
		vi.unstubAllGlobals();
	} );

	// Lays the messages out in the list, as `Messages` renders them, then runs the hook.
	async function render( messages: Message[] ) {
		list.replaceChildren(
			...messages.map( ( { role }, index ) => {
				const element = document.createElement( 'div' );
				element.dataset.role = role;
				Object.defineProperty( element, 'offsetTop', { value: index * MESSAGE_HEIGHT } );
				return element;
			} )
		);
		// Shorter content pulls `scrollTop` back, as in a browser.
		const { scrollTop } = list;
		list.scrollTop = scrollTop;

		await act( async () => {
			root.render( <Probe scrollAreaRef={ scrollAreaRef } messages={ messages } /> );
		} );
	}

	// Runs the queued animation frames, including ones they queue, until none is left.
	function runAnimationFrames() {
		let count = 0;
		for ( const [ id, callback ] of frames ) {
			if ( ++count > 1000 ) {
				throw new Error( 'The scroll animation did not stop.' );
			}
			frames.delete( id );
			callback( 0 );
		}
	}

	async function openHistoryAndScrollUp() {
		await render( history );
		list.dispatchEvent( new Event( 'wheel' ) );
		list.scrollTop = 250;
	}

	it( 'scrolls to a user message added with its reply after a manual scroll', async () => {
		await openHistoryAndScrollUp();
		await render( [ ...history, message( 'question', 'user' ), message( 'answer', 'agent' ) ] );
		runAnimationFrames();

		expect( list.scrollTop ).toBe( history.length * MESSAGE_HEIGHT );
	} );

	it( 'does not scroll to a reply after a manual scroll', async () => {
		await openHistoryAndScrollUp();
		await render( [ ...history, message( 'agent-4', 'agent' ) ] );
		runAnimationFrames();

		expect( list.scrollTop ).toBe( 250 );
	} );

	it( 'scrolls to a sent message and then its reply after a manual scroll', async () => {
		const sent = message( 'user-4', 'user' );

		await openHistoryAndScrollUp();
		await render( [ ...history, sent ] );

		expect( list.scrollTop ).toBe( list.scrollHeight - LIST_HEIGHT );

		await render( [ ...history, sent, message( 'agent-4', 'agent' ) ] );
		runAnimationFrames();

		expect( list.scrollTop ).toBe( history.length * MESSAGE_HEIGHT );
	} );

	it.each< [ string, Message[] ] >( [
		[ 'no message', [] ],
		[ 'a reply', [ message( 'agent-5', 'agent' ) ] ],
	] )(
		'does not scroll after a manual scroll when the turn ends with the sent message under a new id and %s added',
		async ( _, addedMessages ) => {
			await render( history );
			await render( [ ...history, message( 'user-temporary', 'user' ) ] );
			await render( [
				...history,
				message( 'user-temporary', 'user' ),
				message( 'agent-4', 'agent' ),
			] );
			runAnimationFrames();

			list.dispatchEvent( new Event( 'wheel' ) );
			list.scrollTop = 250;
			await render( [
				...history,
				message( 'user-4', 'user' ),
				message( 'agent-4', 'agent' ),
				...addedMessages,
			] );
			runAnimationFrames();

			expect( list.scrollTop ).toBe( 250 );
		}
	);

	it( 'scrolls to user messages added after a manual scroll and a cleared chat', async () => {
		await openHistoryAndScrollUp();
		await render( [] );
		await render( [
			message( 'user-new', 'user' ),
			message( 'agent-new', 'agent' ),
			message( 'question', 'user' ),
			message( 'answer', 'agent' ),
		] );
		runAnimationFrames();

		expect( list.scrollTop ).toBe( 2 * MESSAGE_HEIGHT );
	} );
} );
