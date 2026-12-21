import LanguagePicker, { createLanguageGroups } from '@automattic/language-picker';
import languages from '@automattic/languages';
import { Button, Modal } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useMemo, useState } from 'react';
import { setSessionLocale } from '../../locale/session-locale';
import type { Language } from '@automattic/languages';

import './modal.scss';

export default function LanguageSwitcherNodeModal( {
	currentLocale,
	onClose,
}: {
	currentLocale: string;
	onClose: () => void;
} ) {
	const [ selectedLanguage, setSelectedLanguage ] = useState< Language | undefined >( () =>
		languages.find( ( { langSlug } ) => langSlug === currentLocale )
	);

	const languageGroups = useMemo( () => createLanguageGroups( __ ), [] );

	const apply = ( locale: string ) => {
		setSessionLocale( locale );
		window.location.reload();
	};

	return (
		<Modal
			title={ __( 'Select a language' ) }
			className="omnibar__language-switcher-modal"
			size="large"
			onRequestClose={ onClose }
		>
			<Stack direction="column" gap="lg" className="omnibar__language-switcher-content">
				<div className="omnibar__language-switcher-body">
					<LanguagePicker
						headingTitle
						languages={ languages }
						languageGroups={ languageGroups }
						selectedLanguage={ selectedLanguage }
						onSelectLanguage={ setSelectedLanguage }
					/>
				</div>
				<Stack
					gap="sm"
					align="center"
					justify="flex-end"
					className="omnibar__language-switcher-footer"
				>
					<Button variant="tertiary" onClick={ onClose }>
						{ __( 'Cancel' ) }
					</Button>
					<Button
						variant="primary"
						accessibleWhenDisabled
						disabled={ ! selectedLanguage || selectedLanguage.langSlug === currentLocale }
						onClick={ () => selectedLanguage && apply( selectedLanguage.langSlug ) }
					>
						{ __( 'Apply' ) }
					</Button>
				</Stack>
			</Stack>
		</Modal>
	);
}
