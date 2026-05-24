/**
 * QuickNote Front-end Script
 * Handles single-page application logic: fetching, saving, deleting notes,
 * local validation, live text tracking, and dark mode toggling.
 */

document.addEventListener('DOMContentLoaded', () => {
    // --- DOM Elements ---
    const noteForm = document.getElementById('note-form');
    const noteContent = document.getElementById('note-content');
    const charCounter = document.getElementById('char-counter');
    const notesContainer = document.getElementById('notes-container');
    const notesCountBadge = document.getElementById('notes-count');
    const emptyState = document.getElementById('empty-state');
    const validationError = document.getElementById('validation-error');
    const errorText = document.getElementById('error-text');
    const themeToggleBtn = document.getElementById('theme-toggle');
    const toastContainer = document.getElementById('toast-container');
    const saveBtn = document.getElementById('save-btn');

    // --- State Variables ---
    let notes = []; // Holds the list of loaded notes

    // ==========================================================================
    // Theme Management (Dark / Light Mode)
    // ==========================================================================
    
    /**
     * Initializes the theme based on local storage or system preference.
     */
    function initTheme() {
        const savedTheme = localStorage.getItem('theme');
        if (savedTheme) {
            document.documentElement.setAttribute('data-theme', savedTheme);
        } else {
            // Fallback to system preference
            const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            const theme = prefersDark ? 'dark' : 'light';
            document.documentElement.setAttribute('data-theme', theme);
            localStorage.setItem('theme', theme);
        }
        // Initialize Lucide icons to draw the correct icon (sun/moon)
        lucide.createIcons();
    }

    // Toggle theme on button click
    themeToggleBtn.addEventListener('click', () => {
        const currentTheme = document.documentElement.getAttribute('data-theme');
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        
        document.documentElement.setAttribute('data-theme', newTheme);
        localStorage.setItem('theme', newTheme);
        
        // Show subtle info toast about theme switch
        showToast(`Switched to ${newTheme} mode`, 'info');
    });

    // ==========================================================================
    // Character Counter & Real-time Validation
    // ==========================================================================
    
    noteContent.addEventListener('input', () => {
        const length = noteContent.value.length;
        const maxLength = noteContent.getAttribute('maxlength') || 1000;
        charCounter.textContent = `${length} / ${maxLength}`;
        
        // Add visual warning when reaching 90% capacity
        if (length >= maxLength * 0.9) {
            charCounter.classList.add('warning');
        } else {
            charCounter.classList.remove('warning');
        }
        
        // Auto-hide validation error as user starts typing
        if (length > 0) {
            validationError.style.display = 'none';
            noteContent.parentElement.classList.remove('invalid');
        }
    });

    // ==========================================================================
    // Toast Notification System
    // ==========================================================================
    
    /**
     * Spawns a floating feedback notification that automatically clears itself.
     * @param {string} message - The text to display.
     * @param {'success' | 'danger' | 'warning' | 'info'} type - Type of toast.
     */
    function showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        
        // Select matching icon based on type
        let iconName = 'info';
        if (type === 'success') iconName = 'check-circle';
        if (type === 'danger') iconName = 'x-circle';
        if (type === 'warning') iconName = 'alert-triangle';
        
        toast.innerHTML = `
            <i data-lucide="${iconName}"></i>
            <span>${message}</span>
        `;
        
        toastContainer.appendChild(toast);
        lucide.createIcons(); // Initialize the icon in the new DOM node
        
        // Slide out after 3 seconds
        setTimeout(() => {
            toast.classList.add('leaving');
            // Remove node from DOM after transition completes (300ms)
            toast.addEventListener('animationend', () => {
                toast.remove();
            });
        }, 3200);
    }

    // ==========================================================================
    // Formatting & Time Helpers
    // ==========================================================================
    
    /**
     * Parses SQLite UTC datetime string and returns a human-friendly relative time.
     * Handles browser clock deviations gracefully.
     * @param {string} utcString - Format: "YYYY-MM-DD HH:MM:SS" (from SQLite).
     * @returns {string}
     */
    function formatTimestamp(utcString) {
        if (!utcString) return '';
        try {
            // Regex to extract date parts
            const parts = utcString.match(/(\d+)-(\d+)-(\d+)\s+(\d+):(\d+):(\d+)/);
            if (!parts) return utcString;
            
            // Map parsed parts (note: months are 0-indexed in JS Dates)
            const year = parseInt(parts[1], 10);
            const month = parseInt(parts[2], 10) - 1;
            const day = parseInt(parts[3], 10);
            const hour = parseInt(parts[4], 10);
            const minute = parseInt(parts[5], 10);
            const second = parseInt(parts[6], 10);
            
            // Parse as UTC
            const noteDate = new Date(Date.UTC(year, month, day, hour, minute, second));
            const now = new Date();
            
            const diffMs = now.getTime() - noteDate.getTime();
            const diffSecs = Math.floor(diffMs / 1000);
            
            // Adjust for minor clock discrepancies
            if (diffSecs < 5) {
                return 'Just now';
            }
            if (diffSecs < 60) {
                return `${diffSecs}s ago`;
            }
            
            const diffMins = Math.floor(diffSecs / 60);
            if (diffMins < 60) {
                return `${diffMins}m ago`;
            }
            
            const diffHours = Math.floor(diffMins / 60);
            if (diffHours < 24) {
                return `${diffHours}h ago`;
            }
            
            // For older notes, display fully formatted local time
            return noteDate.toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            });
        } catch (e) {
            console.error("Error parsing UTC timestamp:", e);
            return utcString; // Fallback
        }
    }

    // ==========================================================================
    // Note Card Element Creation
    // ==========================================================================
    
    /**
     * Builds and returns a Note card HTML element.
     * @param {Object} note - The note object containing {id, content, created_at}.
     * @returns {HTMLElement}
     */
    function createNoteCardElement(note) {
        const card = document.createElement('div');
        card.className = 'note-card';
        card.setAttribute('data-id', note.id);
        
        // Escape HTML to prevent XSS (Security best practice)
        const escapedContent = note.content
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
        
        card.innerHTML = `
            <div class="note-body">${escapedContent}</div>
            <div class="note-footer">
                <span class="note-time" title="UTC Time: ${note.created_at}">
                    <i data-lucide="clock"></i>
                    <span>${formatTimestamp(note.created_at)}</span>
                </span>
                <button class="btn-delete" aria-label="Delete note">
                    <i data-lucide="trash-2"></i>
                </button>
            </div>
        `;
        
        return card;
    }

    // ==========================================================================
    // API Integration: Fetch, Save, and Delete
    // ==========================================================================
    
    /**
     * Fetches all notes from the Flask backend REST API.
     */
    async function fetchNotes() {
        try {
            const response = await fetch('/get_notes');
            
            if (!response.ok) {
                throw new Error(`Server returned HTTP ${response.status}`);
            }
            
            notes = await response.json();
            renderNotes();
            
        } catch (error) {
            console.error('Error fetching notes:', error);
            // Hide loading skeleton
            notesContainer.innerHTML = '';
            showToast('Unable to connect to server. Showing offline state.', 'danger');
            
            // Show empty/failed state layout
            emptyState.style.display = 'flex';
            emptyState.querySelector('h3').textContent = 'Server Unreachable';
            emptyState.querySelector('p').textContent = 'Please check if the Flask server is running and reload.';
        }
    }

    /**
     * Renders the local notes state array to the grid.
     */
    function renderNotes() {
        // Clear previous content
        notesContainer.innerHTML = '';
        
        // Set notes count badge
        notesCountBadge.textContent = notes.length;
        
        if (notes.length === 0) {
            emptyState.style.display = 'flex';
            notesContainer.style.display = 'none';
        } else {
            emptyState.style.display = 'none';
            notesContainer.style.display = 'grid';
            
            // Append note elements
            notes.forEach(note => {
                const card = createNoteCardElement(note);
                notesContainer.appendChild(card);
            });
            
            // Trigger Lucide SVG replacements
            lucide.createIcons();
        }
    }

    /**
     * Saves a new note to the SQLite database by posting to Flask.
     * @param {string} content - The cleaned text content of the note.
     */
    async function saveNote(content) {
        // Disable save button to avoid duplicate clicks
        saveBtn.disabled = true;
        saveBtn.style.opacity = '0.7';
        saveBtn.querySelector('span').textContent = 'Saving...';
        
        try {
            const response = await fetch('/add_note', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ content })
            });
            
            const result = await response.json();
            
            if (!response.ok) {
                throw new Error(result.error || 'Server error occurred while saving.');
            }
            
            // Add note to front of array state (since API returns reverse-chronological order)
            notes.unshift(result);
            
            // Prepend elements directly to grid with clean slide animation
            if (notes.length === 1) {
                // If it was the first note, hide the empty state first
                emptyState.style.display = 'none';
                notesContainer.style.display = 'grid';
            }
            
            const card = createNoteCardElement(result);
            notesContainer.insertBefore(card, notesContainer.firstChild);
            
            // Update counts & redraw icons
            notesCountBadge.textContent = notes.length;
            lucide.createIcons();
            
            // Reset input form
            noteForm.reset();
            charCounter.textContent = '0 / 1000';
            charCounter.classList.remove('warning');
            
            showToast('Note saved successfully!', 'success');
            
        } catch (error) {
            console.error('Error saving note:', error);
            showToast(error.message || 'Failed to save note.', 'danger');
        } finally {
            // Restore button state
            saveBtn.disabled = false;
            saveBtn.style.opacity = '1';
            saveBtn.querySelector('span').textContent = 'Save Note';
        }
    }

    /**
     * Deletes a note by ID.
     * @param {number} id - Note ID in the SQLite DB.
     * @param {HTMLElement} cardElement - Note Card DOM node to animate out.
     */
    async function deleteNote(id, cardElement) {
        try {
            const response = await fetch(`/delete_note/${id}`, {
                method: 'DELETE'
            });
            
            const result = await response.json();
            
            if (!response.ok) {
                throw new Error(result.error || 'Failed to delete note.');
            }
            
            // Add deleting animation class
            cardElement.classList.add('deleting');
            
            // Wait for CSS slideOutDown animation to complete (350ms)
            cardElement.addEventListener('animationend', () => {
                // Remove from state array
                notes = notes.filter(note => note.id !== id);
                
                // Remove card from DOM
                cardElement.remove();
                
                // Update badge and check empty states
                notesCountBadge.textContent = notes.length;
                if (notes.length === 0) {
                    emptyState.style.display = 'flex';
                    notesContainer.style.display = 'none';
                }
            });
            
            showToast('Note deleted.', 'success');
            
        } catch (error) {
            console.error('Error deleting note:', error);
            showToast(error.message || 'Could not delete note.', 'danger');
        }
    }

    // ==========================================================================
    // Form Submit & Click Handler Setup
    // ==========================================================================
    
    // Form submission action
    noteForm.addEventListener('submit', (e) => {
        e.preventDefault();
        
        const content = noteContent.value.trim();
        
        // Simple Validation: Prevent empty submissions
        if (!content) {
            errorText.textContent = 'A note cannot be empty or contain only whitespace.';
            validationError.style.display = 'flex';
            noteContent.parentElement.classList.add('invalid');
            
            // Bounce text input for feedback attention
            noteContent.focus();
            showToast('Please type something first!', 'warning');
            return;
        }
        
        // Post Note Content to Server
        saveNote(content);
    });

    // Event Delegation: Delete Note button trigger
    notesContainer.addEventListener('click', (e) => {
        // Find if target is a delete button or child icon of a delete button
        const deleteBtn = e.target.closest('.btn-delete');
        if (!deleteBtn) return;
        
        const card = deleteBtn.closest('.note-card');
        const noteId = parseInt(card.getAttribute('data-id'), 10);
        
        if (noteId) {
            deleteNote(noteId, card);
        }
    });

    // ==========================================================================
    // App Initialization Bootstrapping
    // ==========================================================================
    initTheme();
    fetchNotes();
});
