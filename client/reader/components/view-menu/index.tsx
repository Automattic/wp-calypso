import { isEnabled } from '@automattic/calypso-config';
import { DropdownMenu, MenuGroup, MenuItem } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { CogIcon } from 'calypso/reader/components/icons/cog-icon';
import { useSelector } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { useRecordReaderTracksEvent } from 'calypso/state/reader/analytics/useRecordReaderTracksEvent';
import { useReaderView, type ReaderView } from './use-reader-view';
import './style.scss';

interface Choice< T extends string > {
	options: { value: T; label: string }[];
	value: T;
	onChange: ( value: T ) => void;
}

function ChoiceGroup< T extends string >( {
	label,
	options,
	value: selectedValue,
	onChange,
	onClose,
}: Choice< T > & { label: string; onClose: () => void } ) {
	return (
		<MenuGroup label={ label }>
			{ options.map( ( { value, label: optionLabel } ) => (
				<MenuItem
					key={ value }
					role="menuitemradio"
					isSelected={ value === selectedValue }
					onClick={ () => {
						if ( value !== selectedValue ) {
							onChange( value );
						}
						onClose();
					} }
				>
					{ optionLabel }
				</MenuItem>
			) ) }
		</MenuGroup>
	);
}

interface ViewMenuProps {
	/** Adds a second group, for feeds that can be sorted. */
	sort?: Choice< string >;
}

/**
 * The cog menu for choosing how every Reader feed shows its posts. Logged-out visitors don't get it,
 * since they have no account to save the choice to.
 */
export function ViewMenu( { sort }: ViewMenuProps ) {
	const translate = useTranslate();
	const recordReaderTracksEvent = useRecordReaderTracksEvent();
	const isLoggedIn = useSelector( isUserLoggedIn );
	const { view, setView } = useReaderView();

	if ( ! isEnabled( 'reader/views' ) || ! isLoggedIn ) {
		return null;
	}

	const viewOptions: Choice< ReaderView >[ 'options' ] = [
		{
			value: 'compact',
			label: translate( 'Compact', { context: 'Reader feed view', textOnly: true } ),
		},
		{
			value: 'summary',
			label: translate( 'Summary', { context: 'Reader feed view', textOnly: true } ),
		},
		{
			value: 'full-post',
			label: translate( 'Full post', { context: 'Reader feed view', textOnly: true } ),
		},
	];

	const selectView = ( value: ReaderView ) => {
		setView( value );
		recordReaderTracksEvent( 'calypso_reader_view_selected', { view: value } );
	};

	return (
		<DropdownMenu
			className="reader-view-menu"
			icon={ <CogIcon /> }
			label={ translate( 'View options' ) }
			toggleProps={ { className: 'reader-view-menu__toggle' } }
			popoverProps={ { placement: 'bottom-end', className: 'reader-view-menu__popover' } }
		>
			{ ( { onClose } ) => (
				<>
					<ChoiceGroup
						label={ translate( 'View', { context: 'noun', textOnly: true } ) }
						options={ viewOptions }
						value={ view }
						onChange={ selectView }
						onClose={ onClose }
					/>
					{ sort && (
						<ChoiceGroup
							label={ translate( 'Sort', { context: 'noun', textOnly: true } ) }
							{ ...sort }
							onClose={ onClose }
						/>
					) }
				</>
			) }
		</DropdownMenu>
	);
}
