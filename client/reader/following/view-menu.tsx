import { DropdownMenu, MenuGroup, MenuItem } from '@wordpress/components';
import { cog } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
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
			value: 'normal',
			label: translate( 'Normal', { context: 'Reader feed view', textOnly: true } ),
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
			icon={ cog }
			label={ translate( 'View options' ) }
			toggleProps={ { className: 'following__view-menu-toggle' } }
			popoverProps={ { placement: 'bottom-end' } }
		>
			{ ( { onClose } ) => (
				<MenuGroup label={ translate( 'View', { context: 'noun', textOnly: true } ) }>
					{ options.map( ( { value, label } ) => (
						<MenuItem
							key={ value }
							role="menuitemradio"
							isSelected={ value === view }
							iconPosition="left"
							// An empty icon keeps the labels aligned.
							icon={
								<svg viewBox="0 0 24 24">
									{ value === view && <circle cx="12" cy="12" r="4" /> }
								</svg>
							}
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
