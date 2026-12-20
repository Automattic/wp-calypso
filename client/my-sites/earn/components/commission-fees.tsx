import { ExternalLink } from '@automattic/components';
import { addQueryArgs } from '@wordpress/url';
import { useTranslate } from 'i18n-calypso';
import { preventWidows } from 'calypso/lib/formatting';
import { useSelector } from 'calypso/state';
import isSiteAutomatedTransfer from 'calypso/state/selectors/is-site-automated-transfer';
import isSiteWpcomStaging from 'calypso/state/selectors/is-site-wpcom-staging';
import { isJetpackSite } from 'calypso/state/sites/selectors';
import { getSelectedSite } from 'calypso/state/ui/selectors';
import { getUpsellReturnUrl } from '../upsell-return-url';

type CommissionFeesProps = {
	className?: string;
	commission: number | null;
	iconSize?: number;
	siteSlug?: string | null;
	isPlan100YearPlan?: boolean;
};

const CommissionFees = ( {
	className,
	commission,
	iconSize = 16,
	siteSlug,
	isPlan100YearPlan,
}: CommissionFeesProps ) => {
	const translate = useTranslate();
	const site = useSelector( getSelectedSite );
	const isJetpack = useSelector( ( state ) => isJetpackSite( state, site?.ID ) );
	const isAtomicSite = useSelector( ( state ) => isSiteAutomatedTransfer( state, site?.ID ) );
	const isWpcomStaging = useSelector( ( state ) => isSiteWpcomStaging( state, site?.ID ?? null ) );

	if ( commission === null ) {
		return null;
	}

	if ( isWpcomStaging ) {
		return null;
	}

	const isJetpackNotAtomic = isJetpack && ! isAtomicSite;

	const upgradeLinkHost = isJetpackNotAtomic
		? 'https://jetpack.com/creator/#pricing'
		: addQueryArgs( `https://wordpress.com/plans/${ siteSlug ? siteSlug : '' }`, {
				redirect_to: getUpsellReturnUrl(),
			} );

	const upgradeLink =
		commission === 0 || isPlan100YearPlan ? null : (
			<>
				{ ' ' }
				<a href={ upgradeLinkHost }>
					{ /* translators: 'Upgrade to a paid plan to lower transaction fee % for payment features. */ }
					{ translate( 'Upgrade to lower it.' ) }
				</a>
			</>
		);

	return (
		<span className={ className }>
			{ preventWidows(
				<>
					{ translate(
						'With your current plan, the transaction fee for payments is %(commissionFee)d% (+ {{link}}Stripe fees{{/link}}; currency exchange fees can apply).',
						{
							args: {
								commissionFee: commission * 100,
							},
							components: {
								link: <ExternalLink href="https://stripe.com/pricing" icon iconSize={ iconSize } />,
							},
						}
					) }
					{ upgradeLink }
				</>
			) }
		</span>
	);
};

export default CommissionFees;
