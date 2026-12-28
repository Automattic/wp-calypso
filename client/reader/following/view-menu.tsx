import { DropdownMenu, MenuGroup, MenuItem } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { CogIcon } from 'calypso/reader/components/icons/cog-icon';
import { useRecordReaderTracksEvent } from 'calypso/state/reader/analytics/useRecordReaderTracksEvent';
import { useReaderView, type ReaderView } from './view-preference';

export function ViewMenu() {
	const translate = useTranslate();
	const recordReaderTracksEvent = useRecordReaderTracksEvent();
	const { view, setView } = useReaderView();

	const options: { value: ReaderView; label: string }[] = [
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
		if ( value === view ) {
			return;
		}
		setView( value );
		recordReaderTracksEvent( 'calypso_reader_view_selected', { view: value } );
	};

	return (
		<DropdownMenu
			icon={ <CogIcon /> }
			label={ translate( 'View options' ) }
			toggleProps={ { className: 'following__view-menu-toggle' } }
			popoverProps={ { placement: 'bottom-end', className: 'following__view-menu' } }
		>
			{ ( { onClose } ) => (
				<MenuGroup label={ translate( 'View', { context: 'noun', textOnly: true } ) }>
					{ options.map( ( { value, label } ) => (
						<MenuItem
							key={ value }
							role="menuitemradio"
							isSelected={ value === view }
							onClick={ () => {
								selectView( value );
								onClose();
							} }
						>
							{ label }
						</MenuItem>
					) ) }
				</MenuGroup>
			) }
		</DropdownMenu>
	);
}
