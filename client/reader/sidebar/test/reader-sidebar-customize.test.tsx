/**
 * @vitest-environment jsdom
 */
import { isEnabled } from '@automattic/calypso-config';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { ReaderSidebarCustomize } from '../reader-sidebar-customize';

vi.mock( '@automattic/calypso-config', () => {
	const config = vi.fn();
	const isEnabledMock = vi.fn( () => true );
	return {
		__esModule: true,
		default: Object.assign( config, { isEnabled: isEnabledMock } ),
		isEnabled: isEnabledMock,
	};
} );

describe( 'ReaderSidebarCustomize', () => {
	afterEach( () => {
		vi.clearAllMocks();
		vi.mocked( isEnabled ).mockImplementation( () => true );
		document.querySelector( '.components-popover__fallback-container' )?.remove();
	} );

	it( 'opens the customize menu and toggles section visibility on and off', async () => {
		const user = userEvent.setup();
		const onToggleSectionHidden = vi.fn();

		render(
			<ReaderSidebarCustomize
				hiddenSections={ [ 'lists' ] }
				isReady
				onToggleSectionHidden={ onToggleSectionHidden }
			/>
		);

		await user.click( screen.getByRole( 'button', { name: 'Customize sidebar' } ) );

		const socialToggle = screen.getByRole( 'checkbox', { name: 'Social feeds' } );
		const listsToggle = screen.getByRole( 'checkbox', { name: 'Lists' } );
		const tagsToggle = screen.getByRole( 'checkbox', { name: 'Tags' } );

		expect( socialToggle ).toBeChecked();
		expect( listsToggle ).not.toBeChecked();
		expect( tagsToggle ).toBeChecked();

		await user.click( socialToggle );
		expect( onToggleSectionHidden ).toHaveBeenCalledWith( 'social', true );

		await user.click( listsToggle );
		expect( onToggleSectionHidden ).toHaveBeenCalledWith( 'lists', false );
	} );

	it( 'omits Social feeds when reader/social is disabled and disables the button until ready', async () => {
		const user = userEvent.setup();
		vi.mocked( isEnabled ).mockImplementation( () => false );

		const { rerender } = render(
			<ReaderSidebarCustomize
				hiddenSections={ [] }
				isReady={ false }
				onToggleSectionHidden={ vi.fn() }
			/>
		);

		expect( screen.getByRole( 'button', { name: 'Customize sidebar' } ) ).toBeDisabled();

		rerender(
			<ReaderSidebarCustomize hiddenSections={ [] } isReady onToggleSectionHidden={ vi.fn() } />
		);

		await user.click( screen.getByRole( 'button', { name: 'Customize sidebar' } ) );

		expect( screen.queryByRole( 'checkbox', { name: 'Social feeds' } ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'checkbox', { name: 'Lists' } ) ).toBeChecked();
		expect( screen.getByRole( 'checkbox', { name: 'Tags' } ) ).toBeChecked();
	} );
} );
