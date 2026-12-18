import { Button, Icon, __experimentalHeading as Heading } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
import { check } from '@wordpress/icons';
import { Badge, Stack } from '@wordpress/ui';
import { Card, CardBody } from '../../../../components/card';
import Grid from '../../../../components/grid';
import RouterLinkButton from '../../../../components/router-link-button';
import { Text } from '../../../../components/text';
import NewTabLabel from '../../../components/new-tab-label';
import { CERTIFICATION_EXAM_URL } from '../../constants';
import { useCertification } from '../../hooks/use-certification';
import { useTrackCertificationView } from '../../hooks/use-track-certification-view';
import CertificationCardSkeleton from '../certification-card-skeleton';
import CertificationCodeField from '../certification-code-field';
import type { RecordTracksEvent } from '../../../tiers/types';

/**
 * Leads the Dev tools page, written to the developers who take the exam. The
 * same code sits on the Agency tier page, with every tier's discount.
 */
export default function CertificationDevToolsSection( {
	tiersHref,
	onCodeCopy,
	recordTracksEvent,
}: {
	/** The tier page link for hosts without the dashboard router; without it, the link goes through the router. */
	tiersHref?: string;
	onCodeCopy?: () => void;
	recordTracksEvent?: RecordTracksEvent;
} ) {
	const { isEligible, isLoading, code, discount, isPromo, promoLastDay } = useCertification();
	useTrackCertificationView( isEligible, 'dev_tools', recordTracksEvent );
	const isSmallViewport = useViewportMatch( 'large', '<' );

	if ( isLoading ) {
		return <CertificationCardSkeleton size="large" />;
	}

	if ( ! isEligible ) {
		return null;
	}

	const tiersLinkProps = {
		__next40pxDefaultSize: true,
		variant: 'tertiary',
		onClick: () =>
			recordTracksEvent?.( 'calypso_a4a_certification_tiers_link_click', { source: 'dev_tools' } ),
		children: __( 'See every tier’s discount' ),
	} as const;

	const facts = [
		__( '120 minutes, online or at a test center' ),
		__( 'Multiple-choice and multiple-response questions' ),
		__( 'Valid for three years once you pass' ),
	];

	return (
		<Card size="large" className="a4a-certification-dev-tools">
			<CardBody>
				<Grid
					templateColumns={ isSmallViewport ? '1fr' : 'minmax( 0, 1fr ) minmax( 0, 1fr )' }
					gap="3xl"
				>
					<Stack direction="column" gap="lg" align="flex-start" justify="flex-start">
						<Stack direction="column" gap="sm">
							<Stack gap="sm" align="center" justify="flex-start" wrap="wrap">
								<Heading level={ 2 } size={ 20 } weight={ 500 }>
									{ __( 'Advanced Professional WordPress Developer' ) }
								</Heading>
							</Stack>
							<Text weight={ 500 }>{ __( 'Prove what your developers can build' ) }</Text>
						</Stack>
						<Text size={ 15 } style={ { textWrap: 'balance' } }>
							{ __(
								'Showcase your expertise in building secure, scalable, and high-performance WordPress solutions. Every developer on your team can take the exam at your agency’s discount.'
							) }
						</Text>
						<Stack
							direction="column"
							gap="xs"
							render={ <ul /> }
							role="list"
							style={ { margin: 0, padding: 0, listStyle: 'none' } }
						>
							{ facts.map( ( fact ) => (
								<Stack
									gap="xs"
									align="flex-start"
									justify="flex-start"
									render={ <li /> }
									key={ fact }
								>
									<Icon
										icon={ check }
										size={ 24 }
										style={ { flexShrink: 0, color: 'var(--wp-admin-theme-color)' } }
									/>
									<Text size={ 15 } lineHeight="24px">
										{ fact }
									</Text>
								</Stack>
							) ) }
						</Stack>
					</Stack>
					<Stack direction="column" gap="lg" align="flex-start" justify="flex-start">
						<Stack direction="column" gap="sm" align="flex-start">
							<Text variant="muted" size={ 11 } weight={ 500 } lineHeight="16px" upperCase>
								{ __( 'Your agency’s discount' ) }
							</Text>
							<Stack gap="md" align="center" justify="flex-start" wrap="wrap">
								<Heading level={ 3 } size={ 32 } weight={ 500 } lineHeight="40px">
									{ sprintf(
										/* translators: %d is a percentage discount */
										__( '%d%% off' ),
										discount
									) }
								</Heading>
								{ isPromo && (
									<Badge intent="stable">
										{ sprintf(
											/* translators: %s is a date, e.g. March 31, 2027 */
											__( 'Doubled until %s' ),
											promoLastDay
										) }
									</Badge>
								) }
							</Stack>
						</Stack>
						<div style={ { width: '100%' } }>
							<CertificationCodeField
								code={ code }
								source="dev_tools"
								onCopy={ onCodeCopy }
								recordTracksEvent={ recordTracksEvent }
								label={ __( 'Discount code' ) }
								help={ __(
									'Enter it when you buy the exam on Webassessor. Up to 20 uses per year, one per developer.'
								) }
							/>
						</div>
						<Stack gap="lg" align="center" justify="flex-start" wrap="wrap">
							<Button
								__next40pxDefaultSize
								variant="primary"
								href={ CERTIFICATION_EXAM_URL }
								target="_blank"
								rel="noreferrer"
								onClick={ () =>
									recordTracksEvent?.( 'calypso_a4a_certification_exam_click', {
										source: 'dev_tools',
									} )
								}
							>
								<NewTabLabel>{ __( 'Sign up for the exam' ) }</NewTabLabel>
							</Button>
							{ tiersHref ? (
								<Button { ...tiersLinkProps } href={ tiersHref } />
							) : (
								<RouterLinkButton { ...tiersLinkProps } to="/tiers" hash="certification" />
							) }
						</Stack>
					</Stack>
				</Grid>
			</CardBody>
		</Card>
	);
}
