import {
	__experimentalDropdownContentWrapper as DropdownContentWrapper,
	Button,
	Dropdown,
} from '@wordpress/components';
import { info } from '@wordpress/icons';
import { useI18n } from '@wordpress/react-i18n';
import type { ReactNode } from 'react';

import './style.scss';

export const DomainSuggestionPopover = ( { children }: { children: ReactNode } ) => {
	const { __ } = useI18n();

	return (
		<Dropdown
			style={ { display: 'flex' } }
			contentClassName="domain-suggestion-popover"
			focusOnMount
			popoverProps={ { placement: 'right', offset: 12, shift: true } }
			renderToggle={ ( { isOpen, onToggle } ) => (
				<Button
					aria-label={ __( 'Learn more' ) }
					aria-expanded={ isOpen }
					variant="tertiary"
					size="small"
					style={ { color: 'inherit' } }
					icon={ info }
					onClick={ onToggle }
				/>
			) }
			renderContent={ () => (
				<DropdownContentWrapper paddingSize="none">
					<div className="domain-suggestion-popover__content">{ children }</div>
				</DropdownContentWrapper>
			) }
		/>
	);
};
