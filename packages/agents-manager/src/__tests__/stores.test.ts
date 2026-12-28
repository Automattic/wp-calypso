import { AgentsManager } from '@automattic/data-stores';
import { type MockedFunction, vi } from 'vitest';
import { isAgentTeaserHost } from '../utils/is-agent-teaser-host';
import { isReaderChatHost } from '../utils/is-reader-chat-agent';

vi.mock( '@automattic/data-stores', () => ( {
	AgentsManager: {
		register: vi.fn( () => 'automattic/agents-manager' ),
	},
} ) );

vi.mock( '../utils/is-agent-teaser-host', () => ( {
	isAgentTeaserHost: vi.fn(),
} ) );

vi.mock( '../utils/is-reader-chat-agent', () => ( {
	isReaderChatHost: vi.fn(),
} ) );

const mockRegister = AgentsManager.register as MockedFunction< typeof AgentsManager.register >;
const mockIsAgentTeaserHost = isAgentTeaserHost as MockedFunction< typeof isAgentTeaserHost >;
const mockIsReaderChatHost = isReaderChatHost as MockedFunction< typeof isReaderChatHost >;

async function getShouldUsePersistedState() {
	// The store registers on import, so each test needs a fresh import.
	vi.resetModules();
	await import( '../stores' );

	const shouldUsePersistedState = mockRegister.mock.calls[ 0 ]?.[ 0 ]?.shouldUsePersistedState;
	if ( ! shouldUsePersistedState ) {
		throw new Error( 'Expected the store to register a persisted-state callback.' );
	}

	return shouldUsePersistedState;
}

describe( 'Agents Manager store', () => {
	beforeEach( () => {
		mockIsReaderChatHost.mockReturnValue( false );
		mockIsAgentTeaserHost.mockReturnValue( false );
	} );

	it( 'uses persisted state only for non-Reader Chat hosts', async () => {
		const shouldUsePersistedState = await getShouldUsePersistedState();

		expect( shouldUsePersistedState() ).toBe( true );

		mockIsReaderChatHost.mockReturnValue( true );
		expect( shouldUsePersistedState() ).toBe( false );
	} );

	it( 'neither reads nor saves the chat state on a teaser host', async () => {
		const shouldUsePersistedState = await getShouldUsePersistedState();

		mockIsAgentTeaserHost.mockReturnValue( true );
		expect( shouldUsePersistedState() ).toBe( false );
	} );
} );
