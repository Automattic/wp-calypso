import { Step } from '@automattic/onboarding';
import { useMutation } from '@tanstack/react-query';
import { Button, Notice, __experimentalVStack as VStack } from '@wordpress/components';
import { useI18n } from '@wordpress/react-i18n';
import DocumentHead from 'calypso/components/data/document-head';
import wpcom from 'calypso/lib/wp';
import type { Step as StepType } from '../../types';

interface PreviewSite {
	claim_url: string;
}

// The `/agent` route returns a claim link that works on its own. The plain route keeps the claim
// secret in a cookie and links to a Calypso page instead.
const createPreviewSite = (): Promise< PreviewSite > =>
	wpcom.req.post(
		{ path: '/wow-funnel/preview-sites/anonymous/agent', apiNamespace: 'wpcom/v2' },
		{ themes: [ 'pub/ipsum' ] }
	);

const IpsumPreviewCreate: StepType< { submits: { claimUrl: string } } > =
	function IpsumPreviewCreate( { navigation } ) {
		const { __ } = useI18n();
		const { mutate, isPending, isSuccess, isError } = useMutation( {
			mutationFn: createPreviewSite,
			onSuccess: ( { claim_url } ) => navigation.submit?.( { claimUrl: claim_url } ),
		} );
		// Stays busy after success, while the browser leaves for the claim link.
		const isBusy = isPending || isSuccess;
		const heading = __( 'Create a preview site' );

		return (
			<>
				<DocumentHead title={ heading } />
				<Step.CenteredColumnLayout
					columnWidth={ 6 }
					topBar={ <Step.TopBar /> }
					heading={
						<Step.Heading
							text={ heading }
							subText={ __( 'Make a site with the Ipsum theme. No account needed.' ) }
						/>
					}
				>
					<VStack spacing={ 4 } alignment="center">
						{ isError && (
							<Notice status="error" isDismissible={ false }>
								{ __( 'We couldn’t make a preview site. Please try again.' ) }
							</Notice>
						) }
						<Button
							__next40pxDefaultSize
							variant="primary"
							onClick={ () => mutate() }
							isBusy={ isBusy }
							disabled={ isBusy }
						>
							{ isBusy ? __( 'Creating your site…' ) : __( 'Create preview site' ) }
						</Button>
					</VStack>
				</Step.CenteredColumnLayout>
			</>
		);
	};

export default IpsumPreviewCreate;
