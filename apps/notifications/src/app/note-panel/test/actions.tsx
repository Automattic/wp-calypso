import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { resetInbox } from '../../../testing-library/reset-inbox';
import { AppProvider } from '../../context';
import { listen } from '../../events';
import NotePanel from '../index';
import type { FilterName } from '../../types';

const noop = () => {};

describe( 'NotePanel settings', () => {
	it( 'opens the notification settings straight from the gear', async () => {
		resetInbox();
		const onViewSettings = vi.fn();
		const stop = listen( { VIEW_SETTINGS: [ onViewSettings ] } );

		render(
			<AppProvider client={ null } locale="en" features={ { viewSettings: true } }>
				<NotePanel
					filterName={ 'all' as FilterName }
					setFilterName={ noop }
					selectedNoteId={ undefined }
					setSelectedNoteId={ noop }
				/>
			</AppProvider>
		);

		await userEvent.click( screen.getByRole( 'button', { name: 'Settings' } ) );

		stop();
		expect( onViewSettings ).toHaveBeenCalled();
	} );
} );
