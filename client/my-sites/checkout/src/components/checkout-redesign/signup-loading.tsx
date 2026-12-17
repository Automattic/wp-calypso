import { useTranslate } from 'i18n-calypso';

/** A grey bar where a line of text, a field or a button will be. */
function Bar( { width = '100%', height = 16 }: { width?: number | string; height?: number } ) {
	return <span className="checkout-redesign-loading__bar" style={ { width, height } } />;
}

/** Two bars at the ends of a row: a name and its price. */
function Row( { start, end, height }: { start: number; end: number; height?: number } ) {
	return (
		<div className="checkout-redesign-loading__row">
			<Bar width={ start } height={ height } />
			<Bar width={ end } height={ height } />
		</div>
	);
}

function DomainSection() {
	return (
		<div className="checkout-redesign-loading__section">
			<Bar width={ 140 } height={ 24 } />
			<Bar width="70%" />
			<Bar height={ 40 } />
		</div>
	);
}

function Plan() {
	return (
		<>
			<div className="checkout-redesign-loading__lines">
				<Row start={ 150 } end={ 60 } height={ 20 } />
				<Row start={ 120 } end={ 50 } />
			</div>
			<div className="checkout-redesign-loading__terms">
				{ [ 60, 50, 54, 54 ].map( ( width, index ) => (
					<Row key={ index } start={ width } end={ 56 } />
				) ) }
			</div>
			<div className="checkout-redesign-loading__lines">
				<Bar width={ 150 } />
				{ [ 180, 110, 130, 140 ].map( ( width, index ) => (
					<Row key={ index } start={ width } end={ 70 } />
				) ) }
			</div>
		</>
	);
}

/**
 * Single-page signup's form while checkout loads: the domain (on a phone it's
 * with the plan, above the form), the contact details and the payment methods.
 */
export function SignupLoadingForm( { isLargeViewport }: { isLargeViewport: boolean } ) {
	const translate = useTranslate();
	return (
		<>
			<p className="screen-reader-text" role="status">
				{ translate( 'Loading checkout' ) }
			</p>
			<div className="checkout-redesign-loading is-form" aria-hidden>
				{ isLargeViewport && <DomainSection /> }
				<div className="checkout-redesign-loading__section">
					<Bar width={ 190 } height={ 24 } />
					{ [ 50, 70, 90 ].map( ( width, index ) => (
						<div key={ index } className="checkout-redesign-loading__lines">
							<Bar width={ width } />
							<Bar height={ 40 } />
						</div>
					) ) }
				</div>
				<div className="checkout-redesign-loading__section">
					<Bar width={ 160 } height={ 24 } />
					{ isLargeViewport ? (
						<div className="checkout-redesign-loading__tiles">
							<Bar height={ 72 } />
							<Bar height={ 72 } />
							<Bar height={ 72 } />
						</div>
					) : (
						<Bar height={ 144 } />
					) }
				</div>
			</div>
		</>
	);
}

/**
 * The summary beside it. It uses the loaded summary's own boxes, so they're
 * already in place when the cart arrives: the plan's card and the totals with
 * Pay, or on a phone the folded summary and the plan's card. Without a plan,
 * the summary's card has a domain's row and a phone has no card.
 */
export function SignupLoadingSummary( {
	isLargeViewport,
	hasPlan = true,
}: {
	isLargeViewport: boolean;
	/** Off when only domains are being bought. */
	hasPlan?: boolean;
} ) {
	if ( ! isLargeViewport ) {
		return (
			<div className="checkout-redesign-loading" aria-hidden>
				<div className="checkout-redesign-phone-summary checkout-redesign-loading__phone-summary">
					<Row start={ 120 } end={ 50 } />
				</div>
				<div className="checkout-redesign-phone-cards">
					{ hasPlan && (
						<div className="checkout-redesign-cart-cards__card">
							<Plan />
						</div>
					) }
					<DomainSection />
				</div>
			</div>
		);
	}
	return (
		<div className="checkout-redesign-loading checkout-redesign-summary-rows" aria-hidden>
			<div className="checkout-redesign-summary-rows__card checkout-redesign-loading__plan">
				{ hasPlan ? (
					<Plan />
				) : (
					<div className="checkout-redesign-loading__lines">
						<Row start={ 150 } end={ 60 } />
						<Row start={ 120 } end={ 50 } />
					</div>
				) }
			</div>
			<div className="checkout-redesign-summary-rows__card is-totals">
				<div className="checkout-redesign-loading__lines">
					<Row start={ 60 } end={ 60 } />
					<Row start={ 40 } end={ 90 } />
				</div>
				<div className="checkout-redesign-loading__due">
					<Row start={ 90 } end={ 80 } height={ 24 } />
				</div>
				<Bar height={ 48 } />
			</div>
		</div>
	);
}
