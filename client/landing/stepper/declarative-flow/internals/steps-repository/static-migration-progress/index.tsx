import { useStaticSiteImport } from '@automattic/api-queries';
import {
	getStaticSiteImportDescription,
	StaticSiteImportPreviewWindow,
	StaticSiteImportStageProgress,
} from '@automattic/components/src/static-site-import-progress';
import { Step } from '@automattic/onboarding';
import { __experimentalVStack as VStack } from '@wordpress/components';
import { useI18n } from '@wordpress/react-i18n';
import { useEffect, useEffectEvent, useRef } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import { useSiteData } from 'calypso/landing/stepper/hooks/use-site-data';
import type { Step as StepType } from '../../types';

import './style.scss';

/**
 * Shows a static source copying onto its site, once prepare has started its import, and moves on as
 * it ends: the site's Overview says how it went and offers what comes next.
 */
const StaticMigrationProgress: StepType< {
	submits: { action: 'finished' } | { action: 'stopped' };
} > = function StaticMigrationProgress( { navigation } ) {
	const { __ } = useI18n();
	const query = useQuery();
	const from = query.get( 'from' ) ?? undefined;
	const importSessionId = query.get( 'importSessionId' ) ?? undefined;
	const { siteId } = useSiteData();
	const isPreview = query.get( 'isPreview' ) === 'true';
	// Names the site as the move's destination, as the site's Overview does.
	const siteImport = useStaticSiteImport( siteId, importSessionId, {
		launch: query.get( 'launch' ) === 'true',
	} );
	const status = siteImport?.status;

	const hasSubmitted = useRef( false );
	const submit = useEffectEvent( ( action: 'finished' | 'stopped' ) => {
		if ( ! hasSubmitted.current ) {
			hasSubmitted.current = true;
			navigation.submit?.( { action } );
		}
	} );

	useEffect( () => {
		if ( ! siteId || ! importSessionId ) {
			submit( 'stopped' );
		} else if ( status === 'finished' ) {
			submit( 'finished' );
		} else if ( status && status !== 'moving' ) {
			submit( 'stopped' );
		}
	}, [ siteId, importSessionId, status ] );

	return (
		<>
			<DocumentHead title={ __( 'Copying your site' ) } />
			<Step.WideLayout className="static-migration-progress-step" topBar={ <Step.TopBar /> }>
				<div className="static-migration-progress-step__split">
					<VStack spacing={ 8 } className="static-migration-progress-step__main">
						<Step.Heading
							align="left"
							text={ __( 'Copying your site' ) }
							subText={ getStaticSiteImportDescription( from, isPreview ) }
						/>
						<StaticSiteImportStageProgress
							session={ siteImport?.session }
							isFinished={ status === 'finished' }
							isPreview={ isPreview }
						/>
					</VStack>
					<aside className="static-migration-progress-step__panel">
						<StaticSiteImportPreviewWindow session={ siteImport?.session } sourceUrl={ from } />
					</aside>
				</div>
			</Step.WideLayout>
		</>
	);
};

export default StaticMigrationProgress;
