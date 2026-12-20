// script.js - Version Complète avec API REST

const API_BASE = '/api';

async function apiFetch(path, options = {}) {
    const url = `${API_BASE}${path}`;
    let res;
    try {
        res = await fetch(url, {
            headers: { 'Content-Type': 'application/json', ...options.headers },
            ...options,
        });
    } catch (err) {
        throw new Error(`API inaccessible (${url})`);
    }
    const json = await res.json();
    if (!json.success) {
        // Les erreurs de validation Zod arrivent sous forme de tableau `errors`
        const details = Array.isArray(json.errors)
            ? json.errors.map(e => e.message).join(', ')
            : json.error;
        throw new Error(details || 'Erreur API');
    }
    return json;
}

function mapFicheToApi(fiche) {
    return {
        id: fiche.id,
        name: fiche.name,
        description: fiche.description,
        download_link: fiche.downloadLink,
        image_url: fiche.imageUrl || null,
        version: fiche.version || '',
        category_ids: Array.isArray(fiche.categoryIds)
            ? fiche.categoryIds
            : (fiche.categoryId ? [fiche.categoryId] : []),
    };
}

function mapFicheFromApi(f) {
    return {
        id: f.id,
        name: f.name,
        description: f.description,
        downloadLink: f.download_link || f.downloadLink,
        imageUrl: f.image_url || f.imageUrl || '',
        version: f.version || '',
        categoryIds: Array.isArray(f.category_ids) && f.category_ids.length > 0
            ? f.category_ids
            : (f.category_id ? [f.category_id] : []),
        createdAt: f.created_at || f.createdAt,
    };
}

function mapCategoryToApi(cat) {
    return { id: cat.id, name: cat.name, color: cat.color };
}

function mapCategoryFromApi(c) {
    return { id: c.id, name: c.name, color: c.color };
}

const DataService = {
    async getAllFiches() {
        // L'API pagine (max 200 par page) : on parcourt toutes les pages
        // pour récupérer l'intégralité des fiches sans troncature silencieuse.
        const limit = 200;
        let page = 1;
        let all = [];
        for (;;) {
            const json = await apiFetch(`/fiches?page=${page}&limit=${limit}`);
            const rows = json.data || [];
            all = all.concat(rows);
            const total = (json.meta && json.meta.total) || all.length;
            if (rows.length < limit || all.length >= total) break;
            page++;
        }
        return all.map(mapFicheFromApi);
    },
    async saveFiche(fiche) {
        const body = mapFicheToApi(fiche);
        const json = await apiFetch('/fiches', {
            method: 'POST',
            body: JSON.stringify(body),
        });
        return json.data;
    },
    async deleteFiche(id) {
        await apiFetch(`/fiches/${id}`, { method: 'DELETE' });
    },
    async getAllCategories() {
        const json = await apiFetch('/categories');
        return (json.data || []).map(mapCategoryFromApi);
    },
    async saveCategory(cat) {
        const body = mapCategoryToApi(cat);
        const json = await apiFetch('/categories', {
            method: 'POST',
            body: JSON.stringify(body),
        });
        return json.data;
    },
    async deleteCategory(id) {
        await apiFetch(`/categories/${id}`, { method: 'DELETE' });
    },
    async migrateFromLocalStorage() {
        const fichesRaw = localStorage.getItem('softwareFiches');
        const catsRaw = localStorage.getItem('softwareCategories');
        if (!fichesRaw && !catsRaw) return;
        try {
            await apiFetch('/health');
        } catch {
            console.warn('⚠️ API non disponible, données conservées localement');
            return;
        }
        try {
            if (fichesRaw) {
                const fiches = JSON.parse(fichesRaw);
                for (const f of fiches) await this.saveFiche(f);
                localStorage.removeItem('softwareFiches');
            }
            if (catsRaw) {
                const cats = JSON.parse(catsRaw);
                for (const c of cats) await this.saveCategory(c);
                localStorage.removeItem('softwareCategories');
            }
            console.log('✅ Migration locale terminée');
        } catch (err) {
            console.error('❌ Erreur migration:', err);
        }
    }
};

class SoftwareManager {
    constructor() {
        this.storageKey = 'softwareFiches';
        this.categoriesKey = 'softwareCategories';
        this.editingIndex = null;
        this.allFiches = [];
        this.filteredFiches = [];
        this.allCategories = [];
        this.selectedCategory = null;
        this.init();
    }

    async init() {
        this.applySavedTheme();
        this.cacheElements();
        this.showLoading(true);
        try {
            await DataService.migrateFromLocalStorage();
            await this.loadCategories();
            await this.loadFiches();
            this.attachEventListeners();
            this.renderCategoryFilter();
            this.updateStats();
        } catch (err) {
            console.error('Erreur initialisation:', err);
            this.resultsContainer.innerHTML = `
                <div class="empty-message">
                    <div class="empty-message-icon">🔌</div>
                    <p>Impossible de se connecter au serveur</p>
                    <p style="font-size: 0.95rem; color: #7f8c8d;">
                        Assurez-vous que le backend est lancé sur ${API_BASE}
                    </p>
                    <button onclick="location.reload()" class="btn btn-primary" style="margin-top: 15px;">
                        🔄 Réessayer
                    </button>
                </div>
            `;
        } finally {
            this.showLoading(false);
        }
    }

    showLoading(visible) {
        if (visible) {
            this.resultsContainer.innerHTML = `
                <div class="empty-message">
                    <div class="empty-message-icon">⏳</div>
                    <p>Connexion au serveur...</p>
                </div>
            `;
        }
    }

    // ===== THÈME (sombre / clair) =====
    applySavedTheme() {
        const saved = localStorage.getItem('theme') || 'dark';
        document.documentElement.setAttribute('data-theme', saved);
        if (this.themeIcon && this.themeLabel) {
            this.updateThemeDisplay(saved);
        }
    }

    updateThemeDisplay(theme) {
        if (theme === 'light') {
            this.themeIcon.textContent = '☀️';
            this.themeLabel.textContent = 'Clair';
        } else {
            this.themeIcon.textContent = '🌙';
            this.themeLabel.textContent = 'Sombre';
        }
    }

    toggleTheme() {
        const current = document.documentElement.getAttribute('data-theme') || 'dark';
        const next = current === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem('theme', next);
        this.updateThemeDisplay(next);
    }

    cacheElements() {
        // Éléments du formulaire
        this.form = document.getElementById('softwareForm');
        this.formContainer = document.getElementById('formContainer');
        this.resultsContainer = document.getElementById('resultsContainer');
        this.toggleFormBtn = document.getElementById('toggleFormBtn');
        this.toggleCategoryBtn = document.getElementById('toggleCategoryBtn');
        this.cancelBtn = document.getElementById('cancelBtn');
        this.resetBtn = document.getElementById('resetBtn');
        this.searchInput = document.getElementById('searchInput');
        this.exportBtn = document.getElementById('exportBtn');
        this.importBtn = document.getElementById('importBtn');
        this.themeBtn = document.getElementById('themeBtn');
        this.themeIcon = document.getElementById('themeIcon');
        this.themeLabel = document.getElementById('themeLabel');
        this.importFile = document.getElementById('importFile');
        this.formTitle = document.getElementById('formTitle');
        this.ficheCountDisplay = document.getElementById('ficheCountDisplay');
        this.imageUrl = document.getElementById('imageUrl');
        this.imagePreview = document.getElementById('imagePreview');
        this.imageFile = document.getElementById('imageFile');
        this.imageFilePreview = document.getElementById('imageFilePreview');
        this.categoryCheckboxes = document.getElementById('categoryCheckboxes');
        // Image importée localement (data-URL), envoyée avec la fiche
        this.importedImageData = null;
        
        // Éléments des catégories
        this.categoryPanel = document.getElementById('categoryPanel');
        this.categoryInput = document.getElementById('categoryName');
        this.categoryColorPicker = document.getElementById('categoryColor');
        this.addCategoryBtn = document.getElementById('addCategoryBtn');
        this.categoriesList = document.getElementById('categoriesList');
        this.closeCategoryPanelBtn = document.getElementById('closeCategoryPanelBtn');
        this.categoryFilterContainer = document.getElementById('categoryFilterContainer');
        this.allCategoriesBtn = document.getElementById('allCategoriesBtn');
        
        // Éléments de stats
        this.totalFichesCount = document.getElementById('totalFichesCount');
        this.totalCategoriesCount = document.getElementById('totalCategoriesCount');
    }

    attachEventListeners() {
        console.log('Attachement des event listeners...');
        
        // Formulaire
        this.form.addEventListener('submit', (e) => this.handleFormSubmit(e));
        this.toggleFormBtn.addEventListener('click', () => this.toggleForm());
        this.cancelBtn.addEventListener('click', () => this.closeForm());
        this.resetBtn.addEventListener('click', () => this.form.reset());
        
        // Recherche et filtrage
        this.searchInput.addEventListener('input', (e) => this.filterFiches(e.target.value));
        
        // Export/Import
        this.exportBtn.addEventListener('click', () => this.exportData());
        this.importBtn.addEventListener('click', () => this.importFile.click());
        this.importFile.addEventListener('change', (e) => this.handleImport(e));
        
        // Thème
        this.themeBtn.addEventListener('click', () => this.toggleTheme());
        
        // Image preview
        this.imageUrl.addEventListener('input', (e) => this.previewImage(e.target.value));
        this.imageFile.addEventListener('change', (e) => this.handleImageFile(e));
        
        // Catégories
        this.toggleCategoryBtn.addEventListener('click', () => this.toggleCategoryPanel());
        this.closeCategoryPanelBtn.addEventListener('click', () => this.closeCategoryPanel());
        this.addCategoryBtn.addEventListener('click', () => this.addCategory());
        this.categoryInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.addCategory();
        });
        this.allCategoriesBtn.addEventListener('click', () => this.filterByCategory(null));
        
        console.log('Event listeners attachés avec succès ✅');
    }

    // ===== GESTION DES CATÉGORIES =====
    async loadCategories() {
        try {
            const categories = await DataService.getAllCategories();
            const defaultCategories = [
                { id: 1, name: 'Design', color: '#e74c3c' },
                { id: 2, name: 'Développement', color: '#3498db' },
                { id: 3, name: 'Bureautique', color: '#27ae60' },
                { id: 4, name: 'Sécurité', color: '#f39c12' },
                { id: 5, name: 'Communication', color: '#9b59b6' },
                { id: 6, name: 'Autre', color: '#95a5a6' }
            ];
            this.allCategories = categories.length > 0 ? categories : defaultCategories;
            if (categories.length === 0) {
                await Promise.all(this.allCategories.map(cat => DataService.saveCategory(cat)));
            }
        } catch (err) {
            console.warn('Impossible de charger les catégories, utilisation des valeurs par défaut:', err);
            this.allCategories = [
                { id: 1, name: 'Design', color: '#e74c3c' },
                { id: 2, name: 'Développement', color: '#3498db' },
                { id: 3, name: 'Bureautique', color: '#27ae60' },
                { id: 4, name: 'Sécurité', color: '#f39c12' },
                { id: 5, name: 'Communication', color: '#9b59b6' },
                { id: 6, name: 'Autre', color: '#95a5a6' }
            ];
            try {
                await Promise.all(this.allCategories.map(cat => DataService.saveCategory(cat)));
            } catch (_) { /* silencieux */ }
        }
        this.updateCategorySelect();
    }

    async loadFiches() {
        try {
            this.allFiches = await DataService.getAllFiches();
        } catch (err) {
            console.warn('Impossible de charger les fiches:', err);
            this.allFiches = [];
        }
        this.applyFilters();
        this.updateStats();
    }

    saveCategories() {
        this.allCategories.forEach(cat => DataService.saveCategory(cat));
    }

    toggleCategoryPanel() {
        console.log('Toggle category panel');
        this.categoryPanel.classList.toggle('hidden');
        if (!this.categoryPanel.classList.contains('hidden')) {
            this.renderCategoriesList();
            this.categoryInput.focus();
        }
    }

    closeCategoryPanel() {
        this.categoryPanel.classList.add('hidden');
        this.categoryInput.value = '';
        this.categoryColorPicker.value = '#3498db';
    }

    addCategory() {
        const name = this.categoryInput.value.trim();
        const color = this.categoryColorPicker.value;

        if (!name) {
            alert('❌ Veuillez entrer un nom de catégorie');
            return;
        }

        if (this.allCategories.some(cat => cat.name.toLowerCase() === name.toLowerCase())) {
            alert('❌ Cette catégorie existe déjà');
            return;
        }

        const newCategory = {
            id: Date.now(),
            name,
            color
        };

        this.allCategories.push(newCategory);
        DataService.saveCategory(newCategory);
        this.renderCategoriesList();
        this.updateCategorySelect();
        this.renderCategoryFilter();
        this.updateStats();
        
        this.categoryInput.value = '';
        this.categoryColorPicker.value = '#3498db';
        
        console.log('✅ Catégorie ajoutée:', newCategory);
    }

    async deleteCategory(categoryId) {
        if (confirm('Êtes-vous sûr de vouloir supprimer cette catégorie ?\nLes fiches associées perdront leur catégorie.')) {
            this.allCategories = this.allCategories.filter(cat => String(cat.id) !== String(categoryId));
            this.allFiches = this.allFiches.map(fiche => {
                if ((fiche.categoryIds || []).some(id => String(id) === String(categoryId))) {
                    fiche.categoryIds = (fiche.categoryIds || []).filter(id => String(id) !== String(categoryId));
                }
                return fiche;
            });
            
            await DataService.deleteCategory(categoryId);
            try {
                await this.saveFiches();
            } catch (err) {
                console.warn('Erreur lors de la mise à jour des fiches après suppression catégorie:', err);
            }
            this.renderCategoriesList();
            this.updateCategorySelect();
            this.renderCategoryFilter();
            await this.loadFiches();
            this.updateStats();
        }
    }

    renderCategoriesList() {
        this.categoriesList.innerHTML = this.allCategories.map(category => {
            const count = this.allFiches.filter(fiche =>
                (fiche.categoryIds || []).some(id => String(id) === String(category.id))).length;
            return `
                <div class="category-item" style="border-left-color: ${category.color};">
                    <div class="category-item-info">
                        <div class="category-color-display" style="background-color: ${category.color};"></div>
                        <div>
                            <div class="category-item-name">${this.escapeHtml(category.name)}</div>
                            <div class="category-item-count">${count} fiche${count !== 1 ? 's' : ''}</div>
                        </div>
                    </div>
                    <div class="category-item-actions">
                        <button class="btn btn-edit" onclick="manager.editCategory('${category.id}')">✏️</button>
                        <button class="btn btn-delete" onclick="manager.deleteCategory('${category.id}')">🗑️</button>
                    </div>
                </div>
            `;
        }).join('');
    }

    editCategory(categoryId) {
        const category = this.allCategories.find(cat => String(cat.id) === String(categoryId));
        if (category) {
            this.categoryInput.value = category.name;
            this.categoryColorPicker.value = category.color;
            this.categoryInput.focus();
        }
    }

    // Cases à cocher des catégories dans le formulaire (multi-sélection)
    updateCategorySelect() {
        if (!this.categoryCheckboxes) return;
        this.categoryCheckboxes.innerHTML = this.allCategories.map(category => `
            <label class="category-checkbox">
                <input type="checkbox" name="categoryCheck" value="${category.id}">
                <span class="category-dot" style="background-color: ${category.color};"></span>
                <span>${this.escapeHtml(category.name)}</span>
            </label>
        `).join('');
    }

    getSelectedCategoryIds() {
        return Array.from(this.categoryCheckboxes.querySelectorAll('input[type="checkbox"]:checked'))
            .map(cb => cb.value);
    }

    setCheckedCategoryIds(ids) {
        const set = new Set((ids || []).map(String));
        this.categoryCheckboxes.querySelectorAll('input[type="checkbox"]').forEach(cb => {
            cb.checked = set.has(String(cb.value));
        });
    }

    // Import d'une image / capture d'écran : lecture en data-URL base64
    handleImageFile(event) {
        const file = event.target.files[0];
        if (!file) {
            this.importedImageData = null;
            this.imageFilePreview.innerHTML = '';
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            alert('❌ Image trop lourde (max 5 Mo)');
            this.imageFile.value = '';
            return;
        }
        const reader = new FileReader();
        reader.onload = (e) => {
            this.importedImageData = e.target.result;
            this.imageFilePreview.innerHTML = `<img src="${this.importedImageData}" alt="Aperçu image importée">`;
        };
        reader.readAsDataURL(file);
    }

    renderCategoryFilter() {
        // Compter les fiches par catégorie
        const allCount = this.allFiches.length;
        this.allCategoriesBtn.textContent = `Tous (${allCount})`;
        
        this.categoryFilterContainer.innerHTML = this.allCategories.map(category => {
            const count = this.allFiches.filter(fiche =>
                (fiche.categoryIds || []).some(id => String(id) === String(category.id))).length;
            return `
                <li>
                    <button 
                        class="category-btn" 
                        onclick="manager.filterByCategory('${category.id}')"
                        style="--cat-color: ${category.color};"
                    >
                        <span class="category-dot" style="background-color: ${category.color};"></span>
                        <span class="category-label">${this.escapeHtml(category.name)}</span>
                        <span class="category-count">${count}</span>
                    </button>
                </li>
            `;
        }).join('');
    }

    filterByCategory(categoryId) {
        this.selectedCategory = categoryId;
        this.updateCategoryFilterButtons();
        this.applyFilters();
    }

    updateCategoryFilterButtons() {
        this.allCategoriesBtn.classList.toggle('active', this.selectedCategory === null);
        // Sélecteur limité au conteneur des catégories : le bouton « Tous »
        // partage la classe .category-btn et décalait la comparaison.
        this.categoryFilterContainer.querySelectorAll('.category-btn').forEach((btn, index) => {
            btn.classList.toggle('active', String(this.selectedCategory) === String(this.allCategories[index].id));
        });
    }

    // ===== GESTION DU FORMULAIRE =====
    toggleForm() {
        console.log('Toggle form');
        this.editingIndex = null;
        this.form.reset();
        this.imagePreview.innerHTML = '';
        this.resetImageFile();
        this.formTitle.textContent = '➕ Ajouter une nouvelle fiche';
        this.formContainer.classList.toggle('hidden');
        if (!this.formContainer.classList.contains('hidden')) {
            this.updateCategorySelect();
            document.getElementById('name').focus();
        }
        this.clearErrors();
    }

    resetImageFile() {
        this.importedImageData = null;
        if (this.imageFile) this.imageFile.value = '';
        if (this.imageFilePreview) this.imageFilePreview.innerHTML = '';
    }

    closeForm() {
        this.formContainer.classList.add('hidden');
        this.form.reset();
        this.imagePreview.innerHTML = '';
        this.resetImageFile();
        this.editingIndex = null;
        this.clearErrors();
        document.querySelector('.form-actions button[type="submit"]').textContent = '💾 Enregistrer';
    }

    previewImage(url) {
        if (!url) {
            this.imagePreview.innerHTML = '';
            return;
        }
        const img = new Image();
        img.onload = () => {
            this.imagePreview.innerHTML = `<img src="${url}" alt="Aperçu">`;
        };
        img.onerror = () => {
            this.imagePreview.innerHTML = '<p style="color: #e74c3c; margin: 0;">❌ Image non trouvée</p>';
        };
        img.src = url;
    }

    // ===== VALIDATION =====
    validateForm() {
        this.clearErrors();
        let isValid = true;

        const name = document.getElementById('name').value.trim();
        const description = document.getElementById('description').value.trim();
        const downloadLink = document.getElementById('downloadLink').value.trim();
        const imageUrl = document.getElementById('imageUrl').value.trim();
        const categoryIds = this.getSelectedCategoryIds();

        if (!name) {
            this.showError('nameError', 'Le nom est requis');
            isValid = false;
        }

        if (!description) {
            this.showError('descError', 'La description est requise');
            isValid = false;
        }

        if (!this.isValidUrl(downloadLink)) {
            this.showError('linkError', 'Lien de téléchargement invalide');
            isValid = false;
        }

        // Image : URL optionnelle, mais si renseignée elle doit être valide
        if (imageUrl && !this.isValidUrl(imageUrl)) {
            this.showError('imageError', 'URL de l\'image invalide');
            isValid = false;
        }

        if (categoryIds.length === 0) {
            this.showError('categoryError', 'Sélectionnez au moins une catégorie');
            isValid = false;
        }

        return isValid;
    }

    isValidUrl(string) {
        try {
            new URL(string);
            return true;
        } catch (_) {
            return false;
        }
    }

    showError(elementId, message) {
        const element = document.getElementById(elementId);
        if (element) {
            element.textContent = message;
            element.classList.add('show');
        }
    }

    clearErrors() {
        document.querySelectorAll('.error-message').forEach(el => {
            el.classList.remove('show');
            el.textContent = '';
        });
    }

    // ===== SAUVEGARDE ET CHARGEMENT =====
    async handleFormSubmit(event) {
        event.preventDefault();

        if (!this.validateForm()) {
            return;
        }

        const isEdit = this.editingIndex !== null;
        const fiche = {
            // Pour une nouvelle fiche, on n'envoie PAS d'id : c'est la base de
            // données qui l'attribue. Cela évite les ids clients (Date.now())
            // qui entraient en conflit et rendaient l'enregistrement instable.
            id: isEdit ? this.allFiches[this.editingIndex].id : undefined,
            name: document.getElementById('name').value.trim(),
            description: document.getElementById('description').value.trim(),
            downloadLink: document.getElementById('downloadLink').value.trim(),
            // Priorité à l'image importée localement, sinon l'URL saisie
            imageUrl: this.importedImageData || document.getElementById('imageUrl').value.trim(),
            version: document.getElementById('version').value.trim(),
            // Les ids de catégories sont de grands entiers (BIGINT) que le
            // serveur renvoie sous forme de texte : on les garde en texte pour
            // ne pas perdre de précision et pouvoir les comparer correctement.
            categoryIds: this.getSelectedCategoryIds(),
            createdAt: isEdit
                ? this.allFiches[this.editingIndex].createdAt
                : new Date().toISOString()
        };

        try {
            // On n'enregistre QUE la fiche modifiée (et non toutes les fiches),
            // puis on recharge la liste depuis le serveur avant de afficher.
            const saved = await DataService.saveFiche(fiche);
            const serverFiche = mapFicheFromApi(saved);

            if (isEdit) {
                this.allFiches[this.editingIndex] = serverFiche;
                console.log('✏️ Fiche mise à jour:', serverFiche.name);
            } else {
                this.allFiches.push(serverFiche);
                console.log('✅ Fiche créée:', serverFiche.name);
            }

            this.closeForm();
            // Attente explicite du rechargement : la fiche apparaîtra
            // immédiatement, sans rafraîchissement manuel de la page.
            await this.loadFiches();
            this.renderCategoryFilter();
            this.updateStats();
        } catch (err) {
            console.error('❌ Erreur lors de la sauvegarde:', err);
            alert('❌ Erreur lors de la sauvegarde : ' + err.message);
        }
    }

    saveFiches() {
        return Promise.all(this.allFiches.map(fiche => DataService.saveFiche(fiche)));
    }

    saveCategories() {
        return Promise.all(this.allCategories.map(cat => DataService.saveCategory(cat)));
    }

    // ===== RECHERCHE ET FILTRAGE =====
    filterFiches(query) {
        console.log('Recherche:', query);
        this.applyFilters();
    }

    applyFilters() {
        const searchTerm = this.searchInput.value.toLowerCase();
        
        this.filteredFiches = this.allFiches.filter(fiche => {
            // Filtre de recherche
            const matchesSearch = !searchTerm || 
                fiche.name.toLowerCase().includes(searchTerm) ||
                fiche.description.toLowerCase().includes(searchTerm) ||
                (fiche.version && fiche.version.toLowerCase().includes(searchTerm));
            
            // Filtre de catégorie (une fiche peut avoir plusieurs catégories)
            const matchesCategory = !this.selectedCategory ||
                (fiche.categoryIds || []).some(id => String(id) === String(this.selectedCategory));
            
            return matchesSearch && matchesCategory;
        });
        
        this.updateCount();
        this.render();
    }

    // ===== ÉDITION ET SUPPRESSION =====
    editFiche(index) {
        const fiche = this.allFiches[index];
        
        document.getElementById('name').value = fiche.name;
        document.getElementById('description').value = fiche.description;
        document.getElementById('downloadLink').value = fiche.downloadLink;
        document.getElementById('version').value = fiche.version || '';
        // URL simple dans le champ ; image importée stockée séparément
        if (fiche.imageUrl && !fiche.imageUrl.startsWith('data:')) {
            document.getElementById('imageUrl').value = fiche.imageUrl;
        } else {
            document.getElementById('imageUrl').value = '';
        }
        this.setCheckedCategoryIds(fiche.categoryIds);

        if (fiche.imageUrl && fiche.imageUrl.startsWith('data:')) {
            this.importedImageData = fiche.imageUrl;
            this.imageFilePreview.innerHTML = `<img src="${fiche.imageUrl}" alt="Image de la fiche">`;
        } else {
            this.importedImageData = null;
            this.imageFilePreview.innerHTML = '';
            this.previewImage(fiche.imageUrl);
        }
        this.editingIndex = index;
        this.formTitle.textContent = '✏️ Éditer la fiche';
        this.formContainer.classList.remove('hidden');
        document.querySelector('.form-actions button[type="submit"]').textContent = '💾 Mettre à jour';
        document.getElementById('name').focus();
        this.clearErrors();
        
        console.log('✏️ Édition de:', fiche.name);
    }

    async deleteFiche(index) {
        const fiche = this.allFiches[index];
        if (confirm(`Êtes-vous sûr de vouloir supprimer "${fiche.name}" ?`)) {
            await DataService.deleteFiche(fiche.id);
            this.allFiches.splice(index, 1);
            // Re-rendu immédiat de la grille : la fiche supprimée disparaît
            // sans besoin de rafraîchir la page.
            this.applyFilters();
            this.renderCategoryFilter();
            this.updateStats();
            console.log('🗑️ Fiche supprimée:', fiche.name);
        }
    }

    // ===== EXPORT / IMPORT =====
    exportData() {
        const data = {
            fiches: this.allFiches,
            categories: this.allCategories,
            exportDate: new Date().toISOString()
        };
        const dataStr = JSON.stringify(data, null, 2);
        const dataBlob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(dataBlob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `fiches_logiciels_${new Date().toISOString().split('T')[0]}.json`;
        link.click();
        URL.revokeObjectURL(url);
        
        console.log('📥 Export réussi');
    }

    handleImport(event) {
        const file = event.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const importedData = JSON.parse(e.target.result);
                
                // Vérifier si c'est l'ancien format ou le nouveau
                const fiches = importedData.fiches || (Array.isArray(importedData) ? importedData : []);
                const categories = importedData.categories || [];
                
                if (!Array.isArray(fiches)) {
                    alert('❌ Format de fichier invalide');
                    return;
                }
                
                if (this.allFiches.length > 0) {
                    const shouldReplace = confirm('Voulez-vous remplacer les données existantes ?\n(OK = remplacer, Annuler = fusionner)');
                    
                    if (shouldReplace) {
                        this.allFiches = fiches;
                        this.allCategories = categories.length > 0 ? categories : this.allCategories;
                    } else {
                        this.allFiches = [...this.allFiches, ...fiches];
                        if (categories.length > 0) {
                            categories.forEach(importedCat => {
                                if (!this.allCategories.find(c => c.name.toLowerCase() === importedCat.name.toLowerCase())) {
                                    this.allCategories.push(importedCat);
                                }
                            });
                        }
                    }
                } else {
                    this.allFiches = fiches;
                    if (categories.length > 0) {
                        this.allCategories = categories;
                    }
                }
                
                this.saveFiches().then(() => this.saveCategories()).then(() => this.loadFiches()).then(() => {
                    this.renderCategoriesList();
                    this.updateCategorySelect();
                    this.renderCategoryFilter();
                    this.updateStats();
                    
                    alert(`✅ Import réussi !\n${fiches.length} fiches importées`);
                    console.log('📤 Import réussi');
                });
            } catch (error) {
                alert('❌ Erreur lors de la lecture du fichier');
                console.error(error);
            }
        };
        reader.readAsText(file);
        this.importFile.value = '';
    }

    // ===== RENDU =====
    updateCount() {
        this.ficheCountDisplay.textContent = `${this.filteredFiches.length} fiche${this.filteredFiches.length !== 1 ? 's' : ''}`;
    }

    updateStats() {
        this.totalFichesCount.textContent = this.allFiches.length;
        this.totalCategoriesCount.textContent = this.allCategories.length;
    }

    render() {
        if (this.filteredFiches.length === 0) {
            this.resultsContainer.innerHTML = `
                <div class="empty-message">
                    <div class="empty-message-icon">📭</div>
                    <p>${this.selectedCategory ? 'Aucune fiche dans cette catégorie.' : 'Aucune fiche trouvée.'}</p>
                    <p style="font-size: 0.95rem; color: #7f8c8d;">Créez votre première fiche en cliquant sur "➕ Ajouter Fiche"</p>
                </div>
            `;
            return;
        }

        this.resultsContainer.innerHTML = this.filteredFiches.map((fiche) => {
            const actualIndex = this.allFiches.findIndex(f => String(f.id) === String(fiche.id));
            // Toutes les catégories de la fiche (multi-catégories)
            const ficheCats = (fiche.categoryIds || [])
                .map(id => this.allCategories.find(cat => String(cat.id) === String(id)))
                .filter(Boolean);
            const borderColor = ficheCats.length > 0 ? ficheCats[0].color : '#3498db';
            const imgSrc = fiche.imageUrl || 'icon.svg';

            return `
                <div class="mini-fiche" style="border-top-color: ${borderColor};">
                    <img 
                        src="${imgSrc}" 
                        alt="${fiche.name}" 
                        class="fiche-image" 
                        onerror="this.src='icon.svg'"
                    >
                    
                    <div class="fiche-content">
                        <div class="fiche-header">
                            <h2>${this.escapeHtml(fiche.name)}</h2>
                            ${ficheCats.map(cat => `<span class="fiche-category-tag" style="background-color: ${cat.color};">${this.escapeHtml(cat.name)}</span>`).join('')}
                        </div>
                        
                        ${fiche.version ? `<p class="fiche-version">📦 Version: ${this.escapeHtml(fiche.version)}</p>` : ''}
                        
                        <p class="fiche-description">${this.escapeHtml(fiche.description)}</p>
                        
                        <div class="fiche-actions">
                            <a href="${fiche.downloadLink}" target="_blank" class="btn download-link">⬇️ Télécharger</a>
                            <button class="btn btn-edit" onclick="manager.editFiche(${actualIndex})">✏️</button>
                            <button class="btn btn-delete" onclick="manager.deleteFiche(${actualIndex})">🗑️</button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    escapeHtml(text) {
        const map = {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        };
        return text.replace(/[&<>"']/g, m => map[m]);
    }
}

// Initialisation
let manager;
document.addEventListener('DOMContentLoaded', () => {
    console.log('🚀 Application en cours de démarrage...');
    manager = new SoftwareManager();
    console.log('✅ Application prête !');
});