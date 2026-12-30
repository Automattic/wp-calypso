/**
 * @vitest-environment jsdom
 */
import { renderHook, act } from '@testing-library/react';
import useCachedAnswers from '../use-cached-answers';

describe( 'useCachedAnswers', () => {
	it( 'should update cached answers', () => {
		const surveyKey = 'test-key';
		const initialAnswers = { question1: [ 'option-1' ], question2: [ 'option-3' ] };
		const updatedAnswers = { question1: [ 'option-1', 'option-2' ], question2: [ 'option-3' ] };

		const { result } = renderHook( () => useCachedAnswers( surveyKey ) );

		act( () => {
			result.current.setAnswers( initialAnswers );
		} );

		expect( result.current.answers ).toEqual( initialAnswers );

		act( () => {
			result.current.setAnswers( updatedAnswers );
		} );

		expect( result.current.answers ).toEqual( updatedAnswers );
	} );
} );
