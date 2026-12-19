Feature: Italian reading journey
	As a Reader
	I want to switch Languages from the dropdown
	So that I can read and complete Texts in Italian

	Background:
		Given the application is loaded

	Scenario: Switching to Italian and adding, reading, and completing a Text persists across reload
		When I switch Language to 'Italian'
		Then the current Language is 'Italian'
		Given I add content 'viaggio' 'ciao amico'
		Then 'viaggio' appears in the list
		When I click the link 'viaggio'
		Then 'ciao amico' is visible
		When I complete the text
		Then the completion summary shows 2 newly known words
		And the completion summary shows 0% unfamiliar
		When I open the texts list
		Then the 'viaggio' row shows a Completed badge dated today
		When I reload
		Then the current Language is 'Italian'
		And the 'viaggio' row shows a Completed badge dated today
