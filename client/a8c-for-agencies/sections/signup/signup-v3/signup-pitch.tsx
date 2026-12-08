/**
 * The signup-v3 pitch: a headline and the program pitch (the intro), then one
 * headline number and two plain benefits (the proof). The sidebar shows both;
 * below the sidebar's breakpoint the intro sits above the form and the proof
 * below it.
 */
import { agencyProgramStatsQuery } from '@automattic/api-queries';
import { formatNumber } from '@automattic/number-formatters';
import { useQuery } from '@tanstack/react-query';
import { Icon, payment, tag } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import { preventWidows } from 'calypso/lib/formatting';

const FALLBACK_AGENCY_COUNT = 10000;

// Mirrors the contact form's count, rounded down so the copy reads as a stable "over N,000".
function useAgencyCountLabel() {
	const { data } = useQuery( agencyProgramStatsQuery() );
	// Falls back when the stats are missing or malformed, so it never shows "NaN+".
	const count = Number.isFinite( data?.active_agencies )
		? Math.floor( data!.active_agencies / 1000 ) * 1000
		: FALLBACK_AGENCY_COUNT;
	return formatNumber( count );
}

export function SignupPitchIntro() {
	const translate = useTranslate();
	const agencyCount = useAgencyCountLabel();

	return (
		<>
			<h1 className="a4a-signup-v3-pitch-title">
				{ preventWidows( translate( 'Unlock your agency’s blueprint for growth' ) ) }
			</h1>
			<p className="a4a-signup-v3-pitch-description">
				{ translate(
					'Join %(agencyCount)s+ agencies in the official {{nowrap}}WordPress partner program{{/nowrap}}.',
					{
						args: { agencyCount },
						// Keeps the program's name on one line.
						components: { nowrap: <span className="a4a-signup-v3-nowrap" /> },
					}
				) }
			</p>
		</>
	);
}

export function SignupPitchProof() {
	const translate = useTranslate();

	// One real number leads; the percentages read as plain benefits.
	const perks = [
		{
			icon: payment,
			text: translate(
				'Earn {{strong}}up to 50%{{/strong}} in recurring commissions on referrals',
				{
					components: { strong: <strong /> },
				}
			),
		},
		{
			icon: tag,
			text: translate( 'Save {{strong}}up to 77%{{/strong}} on Automattic hosting and products', {
				components: { strong: <strong /> },
			} ),
		},
	];

	return (
		<div className="a4a-signup-v3-proof">
			<p className="a4a-signup-v3-proof-hero">
				<span className="a4a-signup-v3-proof-value">$6M+</span>
				<span className="a4a-signup-v3-proof-label">
					{ translate( 'in qualified leads sent to partners' ) }
				</span>
			</p>
			<ul className="a4a-signup-v3-perks">
				{ perks.map( ( perk, index ) => (
					<li key={ index }>
						<Icon icon={ perk.icon } size={ 20 } />
						<span>{ perk.text }</span>
					</li>
				) ) }
			</ul>
		</div>
	);
}

export default function SignupPitch() {
	return (
		<div className="a4a-signup-v3-pitch">
			<SignupPitchIntro />
			<SignupPitchProof />
		</div>
	);
}
