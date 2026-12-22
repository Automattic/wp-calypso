import { getLanguage } from '@automattic/i18n-utils';
import { getLocaleSlug } from 'i18n-calypso';
import { Component } from 'react';

class LocaleSuggestionsListItem extends Component {
	handleLocaleSuggestionClick = ( event ) => {
		const { locale, onLocaleSuggestionClick, path } = this.props;

		this.props.recordLocaleSuggestionClick( locale );

		if ( this.hasLocaleDirectionChanged( locale ) ) {
			event.preventDefault();

			window.location = path;
		}

		if ( onLocaleSuggestionClick ) {
			onLocaleSuggestionClick();
		}
	};

	hasLocaleDirectionChanged( locale ) {
		const localeData = getLanguage( locale.locale );
		const currentLocaleData = getLanguage( getLocaleSlug() );

		return localeData.rtl !== currentLocaleData.rtl;
	}

	render() {
		const { locale, path } = this.props;

		return (
			<div className="locale-suggestions__list-item" dir="auto">
				{ locale.availability_text }

				<a
					href={ path }
					onClick={ this.handleLocaleSuggestionClick }
					className="locale-suggestions__locale-link"
				>
					{ locale.name }
				</a>
			</div>
		);
	}
}

export default LocaleSuggestionsListItem;
