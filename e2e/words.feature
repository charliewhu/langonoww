Feature: Words and word status
	As a Reader
	I want to track the Words I know
	So that I can study them

	Background:
		Given the application is loaded

	Scenario: Cycling a Word's status persists across reload and updates the Words list
		Given I add content 'cycle' 'new'
		When I click the link 'cycle'
		And I click the button 'new'
		Then my known words is 1
		And my difficult words is 0
		When I click the button 'new'
		Then my known words is 0
		And my difficult words is 1
		When I open the words list
		Then the word 'new' shows 'new - difficult - seen 1 time'
		When I reload
		Then the word 'new' shows 'new - difficult - seen 1 time'
