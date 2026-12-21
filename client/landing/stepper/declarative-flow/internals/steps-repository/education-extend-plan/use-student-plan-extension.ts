import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import wpcom from 'calypso/lib/wp';

export type StudentPlanToExtend = {
	subscription_id: number;
	blog_id: number;
	site_name: string;
	site_url: string;
	expiry: string;
	extended_expiry: string;
};

export type ExtendedStudentPlan = {
	subscription_id: number;
	blog_id: number;
	site_name: string;
	site_url: string;
	previous_expiry: string;
	expiry: string;
};

const STUDENT_PLANS_QUERY_KEY = [ 'student-plan-extension' ];

const fetchStudentPlansToExtend = (): Promise< { plans: StudentPlanToExtend[] } > =>
	wpcom.req.get( {
		path: '/me/student-plan-extension',
		apiNamespace: 'wpcom/v2',
	} );

export const useStudentPlansToExtend = ( { enabled = true }: { enabled?: boolean } = {} ) =>
	useQuery( {
		queryKey: STUDENT_PLANS_QUERY_KEY,
		queryFn: fetchStudentPlansToExtend,
		select: ( data ) => data.plans,
		enabled,
		// A cached list could show an expiry the last extension already moved.
		staleTime: 0,
		meta: { persist: false },
		retry: false,
	} );

export const useExtendStudentPlan = () => {
	const queryClient = useQueryClient();

	return useMutation< ExtendedStudentPlan, Error, number >( {
		mutationFn: ( subscriptionId ) =>
			wpcom.req.post( {
				path: '/me/student-plan-extension',
				apiNamespace: 'wpcom/v2',
				body: { subscription_id: subscriptionId },
			} ),
		onSettled: () => queryClient.invalidateQueries( { queryKey: STUDENT_PLANS_QUERY_KEY } ),
	} );
};
