import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import { SaveIcon } from './save-icon';
import { useToggleSaved } from './use-toggle-saved';
import type { Post } from 'calypso/reader/data/post';

import './style.scss';

interface ReaderSaveButtonProps {
	post: Post;
	iconSize?: number;
}

export default function ReaderSaveButton( { post, iconSize = 24 }: ReaderSaveButtonProps ) {
	const translate = useTranslate();
	const { saved, isDisabled, toggle } = useToggleSaved( post );
	const tooltip = saved ? translate( 'Saved' ) : translate( 'Save to read later' );

	return (
		<button
			className={ clsx( 'reader-save-button', 'tooltip', { 'is-saved': saved } ) }
			onClick={ toggle }
			aria-label={ tooltip }
			aria-disabled={ isDisabled }
			data-tooltip={ tooltip }
		>
			<SaveIcon iconSize={ iconSize } saved={ !! saved } />
		</button>
	);
}
