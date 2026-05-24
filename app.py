import os
import sqlite3
from flask import Flask, render_template, request, jsonify

# Initialize the Flask application
app = Flask(__name__)

# Configure the SQLite database file path
DATABASE = os.path.join(os.path.abspath(os.path.dirname(__file__)), 'notes.db')

def get_db_connection():
    """
    Establishes and returns a connection to the SQLite database.
    Configures row_factory to sqlite3.Row so we can access columns by name.
    """
    conn = sqlite3.connect(DATABASE)
    # This allows us to access query results like a dictionary (e.g., row['content'])
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    """
    Initializes the database by creating the 'notes' table if it does not already exist.
    """
    with get_db_connection() as conn:
        conn.execute('''
            CREATE TABLE IF NOT EXISTS notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                content TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        ''')
        conn.commit()
    print("Database initialized successfully.")

# Initialize the database when the server starts
init_db()

@app.route('/')
def index():
    """
    Serves the main single-page application user interface.
    Flask will look for this file inside the 'templates' folder.
    """
    return render_template('index.html')

@app.route('/get_notes', methods=['GET'])
def get_notes():
    """
    REST Endpoint: GET /get_notes
    Fetches all notes from the database in reverse chronological order (newest first).
    Returns: JSON list of note objects.
    """
    try:
        with get_db_connection() as conn:
            # Order by created_at desc and then id desc to handle exact same timestamps
            cursor = conn.execute('SELECT id, content, created_at FROM notes ORDER BY created_at DESC, id DESC')
            notes = cursor.fetchall()
            
        # Convert sqlite3.Row objects to standard Python dictionaries for JSON serialization
        notes_list = []
        for row in notes:
            notes_list.append({
                'id': row['id'],
                'content': row['content'],
                'created_at': row['created_at']  # Format: "YYYY-MM-DD HH:MM:SS" (UTC)
            })
            
        return jsonify(notes_list), 200
        
    except Exception as e:
        # Return a server error JSON if anything goes wrong
        return jsonify({'error': f'Database error: {str(e)}'}), 500

@app.route('/add_note', methods=['POST'])
def add_note():
    """
    REST Endpoint: POST /add_note
    Validates and inserts a new note into the SQLite database.
    Expected JSON Input: { "content": "note text here" }
    Returns: JSON representation of the newly created note.
    """
    try:
        # Parse the JSON payload from the request
        data = request.get_json()
        
        # Check if JSON payload exists and contains the 'content' field
        if not data or 'content' not in data:
            return jsonify({'error': 'Missing content in request body.'}), 400
            
        note_content = data['content'].strip()
        
        # Validation: check for empty notes
        if not note_content:
            return jsonify({'error': 'Note content cannot be empty.'}), 400
            
        # Insert the note into the database
        with get_db_connection() as conn:
            cursor = conn.execute(
                'INSERT INTO notes (content) VALUES (?)', 
                (note_content,)
            )
            conn.commit()
            new_id = cursor.lastrowid
            
            # Fetch the newly created note to return the exact timestamp stored in the DB
            cursor = conn.execute('SELECT id, content, created_at FROM notes WHERE id = ?', (new_id,))
            new_note = cursor.fetchone()
            
        # Return the newly created note with a 201 Created status code
        return jsonify({
            'id': new_note['id'],
            'content': new_note['content'],
            'created_at': new_note['created_at']
        }), 201
        
    except Exception as e:
        return jsonify({'error': f'Failed to add note: {str(e)}'}), 500

@app.route('/delete_note/<int:note_id>', methods=['DELETE'])
def delete_note(note_id):
    """
    REST Endpoint: DELETE /delete_note/<note_id>
    Deletes a specific note from the SQLite database.
    Returns: Success JSON response.
    """
    try:
        with get_db_connection() as conn:
            # Check if note exists first
            cursor = conn.execute('SELECT id FROM notes WHERE id = ?', (note_id,))
            note = cursor.fetchone()
            
            if not note:
                return jsonify({'error': 'Note not found.'}), 404
                
            # Perform deletion
            conn.execute('DELETE FROM notes WHERE id = ?', (note_id,))
            conn.commit()
            
        return jsonify({'message': 'Note successfully deleted.', 'id': note_id}), 200
        
    except Exception as e:
        return jsonify({'error': f'Failed to delete note: {str(e)}'}), 500

# Start Flask dev server if script is run directly
if __name__ == '__main__':
    # Running on 127.0.0.1:5000 with debug=True for ease of development
    app.run(debug=True, host='127.0.0.1', port=5000)
