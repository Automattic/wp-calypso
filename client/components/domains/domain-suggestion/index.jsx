import { Button, Gridicon } from '@automattic/components';
import clsx from 'clsx';
import { localize } from 'i18n-calypso';
import { Component } from 'react';
import DomainProductPrice from 'calypso/components/domains/domain-product-price';

import './style.scss';

class DomainSuggestion extends Component {
	static defaultProps = {
		showChevron: false,
	};

	renderPrice() {
		const {
			hidePrice,
			premiumDomain,
			price,
			renewPrice,
			priceRule,
			salePrice,
			isSignupStep,
			showStrikedOutPrice,
		} = this.props;

		if ( hidePrice ) {
			return null;
		}

		if ( premiumDomain?.pending ) {
			return <div className="domain-suggestion__price-placeholder" />;
		}

		return (
			<DomainProductPrice
				price={ price }
				renewPrice={ renewPrice }
				salePrice={ salePrice }
				rule={ priceRule }
				isSignupStep={ isSignupStep }
				showStrikedOutPrice={ showStrikedOutPrice }
			/>
		);
	}

	render() {
		const {
			children,
			extraClasses,
			isAdded,
			isFeatured,
			showStrikedOutPrice,
			hideMatchReasons,
			ariaLabel,
		} = this.props;
		const classes = clsx(
			'domain-suggestion',
			'card',
			'is-compact',
			{
				'is-added': isAdded,
			},
			extraClasses
		);

		const contentClassName = clsx( 'domain-suggestion__content', {
			'domain-suggestion__content-domain': showStrikedOutPrice && ! isFeatured,
		} );

		const [ badges = null, domainContent = null, matchReason = null ] = Array.isArray( children )
			? children
			: [];

		return (
			<div className={ classes } data-e2e-domain={ this.props.domain }>
				{ badges }
				<div className={ contentClassName }>
					{ domainContent }
					{ matchReason }
					{ ( hideMatchReasons || ! isFeatured ) && this.renderPrice() }
					{ ! hideMatchReasons && isFeatured && (
						<div className="domain-suggestion__price-container">{ this.renderPrice() }</div>
					) }
					<div className="domain-suggestion__action-container">
						<Button
							className="domain-suggestion__action"
							onClick={ () => {
								this.props.onButtonClick( isAdded );
							} }
							data-tracks-button-click-source={ this.props.tracksButtonClickSource }
							aria-label={ ariaLabel }
							{ ...this.props.buttonStyles }
						>
							{ this.props.buttonContent }
						</Button>
					</div>
				</div>

				{ this.props.showChevron && (
					<Gridicon className="domain-suggestion__chevron" icon="chevron-right" />
				) }
			</div>
		);
	}
}

function DomainSuggestionPlaceholder() {
	/* eslint-disable wpcalypso/jsx-classname-namespace */
	return (
		<div className="domain-suggestion card is-compact is-placeholder is-clickable">
			<div className="domain-suggestion__content">
				<div />
			</div>
			<div className="domain-suggestion__action" />
			<Gridicon className="domain-suggestion__chevron" icon="chevron-right" />
		</div>
	);
	/* eslint-enable wpcalypso/jsx-classname-namespace */
}

DomainSuggestionPlaceholder.displayName = 'DomainSuggestionPlaceholder';
DomainSuggestion.Placeholder = DomainSuggestionPlaceholder;

const LocalizedDomainSuggestion = localize( DomainSuggestion );
LocalizedDomainSuggestion.Placeholder = DomainSuggestionPlaceholder;

export default LocalizedDomainSuggestion;
