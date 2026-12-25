import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { AiChatIcon } from '../ai-chat-icon';

vi.mock( '@automattic/agenttic-ui', () => ( {
	BigSkyIcon: () => null,
} ) );

const getColorClass = ( chatId: string ) =>
	render( <AiChatIcon chatId={ chatId } /> ).container.firstElementChild?.className;

describe( 'AiChatIcon', () => {
	it( 'uses all five colors', () => {
		const classes = [ '5000', '5001', '5002', '5003', '5004' ].map( getColorClass );

		expect( new Set( classes ).size ).toBe( 5 );
	} );

	it( 'falls back to purple for an ID that is not a number', () => {
		expect( getColorClass( 'not-a-number' ) ).toContain( 'is-purple' );
	} );
} );
