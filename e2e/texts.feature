Feature: Reading a Text end to end
	As a Reader
	I want to add, read and complete a Text
	So that my reading progress is saved locally

	Background:
		Given the application is loaded

	Scenario: Adding, reading and completing a Text persists across reload
		Given I add content 'journey' 'hola amigo'
		Then 'journey' appears in the list
		When I click the link 'journey'
		Then 'hola amigo' is visible
		When I complete the text
		Then the completion summary shows 2 newly known words
		And the completion summary shows 0% unfamiliar
		When I open the texts list
		Then the 'journey' row shows a Completed badge dated today
		When I reload
		Then the 'journey' row shows a Completed badge dated today
