import { createExPlatClient } from '@automattic/explat-client';
import createExPlatClientReactHelpers from '@automattic/explat-client-react-helpers';
import { getAnonId, initializeAnonId } from './internals/anon-id';
import { createFetchExperimentAssignment } from './internals/fetch-experiment-assignment';
import { logError } from './internals/log-error';
import { isDevelopmentMode } from './internals/misc';

initializeAnonId().catch( ( e ) => logError( { message: e.message } ) );

const exPlatClient = createExPlatClient( {
	fetchExperimentAssignment: createFetchExperimentAssignment( 'calypso' ),
	getAnonId,
	logError,
	isDevelopmentMode,
} );

export const {
	loadExperimentAssignment,
	dangerouslyGetExperimentAssignment,
	getFeatureValue,
	prefetchFlagPayload,
} = exPlatClient;

// For experiments set up on ExPlat's wpcom platform, which wpcom code can assign too. Asking for
// them on the calypso platform returns no assignment.
const wpcomExPlatClient = createExPlatClient( {
	fetchExperimentAssignment: createFetchExperimentAssignment( 'wpcom' ),
	getAnonId,
	logError,
	isDevelopmentMode,
} );

export const { loadExperimentAssignment: loadWpcomExperimentAssignment } = wpcomExPlatClient;

const exPlatClientReactHelpers = createExPlatClientReactHelpers( exPlatClient );
export const { useExperiment, Experiment, ProvideExperimentData } = exPlatClientReactHelpers;
