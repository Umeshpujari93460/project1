odoo.define('hr_xploria.employee.exit.management', function(require) {
    "use strict";
    var core = require('web.core');
    var AbstractAction = require('web.AbstractAction');
    var rpc = require('web.rpc');
    var QWeb = core.qweb;
    var ajax = require('web.ajax');
    var session = require('web.session');
    var framework = require('web.framework');
    
    //Employee Exit Tree View Action
    var hrms_employee_exit_tree_view_action = AbstractAction.extend({
        init: function(parent, options) {
            var self = this;
            self._super(parent, options);
            this.form_action_id = false;
            this.filter_dict = {};
            this.default_status_filter = session.is_admin ? 'Submitted' : 'All';
            self.search_data = {
                'order': 'ep.create_date desc',
                'start': 0,
                'length': 10
            };
        },

        events: {
            'click .hrms_create_exit_record': 'click_admin_create_employee_exit_form',
            'click .employee_profile_tree': 'open_employee_profile_form_view',
            'change input[name=employee_exit_status_group_filter]':'change_employee_exit_status_group_filter',
        },
        
        start: function() {
            var self = this;
            self.$el.empty();
            self.search_data['search'] = JSON.stringify({'status_filter':this.default_status_filter});
            rpc.query({
                model: 'employee.exit.data',
                method: 'get_exit_management_data',
                args: [self.search_data],
            }).then(function(result) {
                var show_create_button = result['show_create_button'];
                $('.important_contact_li').hide();
                $('.headerKeyAttributes').empty().append(QWeb.render('EmployeeExitTreeHeader',{ 'session': session, 'show_create_button': show_create_button}));
                $('.headerKeyAttributes').show();
                var totalRecords = result.count;
                self.form_action_id = result['form_action_id'];
                self.fields = ["employee_internal_id", "employee_name", "from_date", "to_date", "exit_type", "exit_status"];
                var main_search = "";
                self.$el.empty().append(QWeb.render('EmployeeProfileExitTreeView', {
                    result: result.data, 'session': session
                }));
                if(session.is_hrms_employee){
					$('input:checkbox[name=employee_exit_status_group_filter]').prop('checked',false);
					self.$el.find('#employee_ftr_all').prop('checked',true);
				}
                var employee_exit_data_table = self.$el.find("#employee_profile_exit_tree_view_table").dataTable({
                    paging: true,
                    searching: true,
                    info: true,
                    "bLengthChange" : false,
                    "processing": true,
                    "serverSide": true,
                    "oLanguage": {
                       "sInfo" : " _START_ - _END_ of _TOTAL_ entries", 
                    },
                    fnRowCallback: function(nRow, aData, iDisplayIndex) {
                        return nRow;
                    },
                    
                    // Will show datatable info only if the record count is more than 10
                    "fnDrawCallback": function(oSettings) {
                        if (totalRecords <= 10) {$('.dataTables_paginate').hide();}
                        else{$('.dataTables_paginate').show();}
                        if(totalRecords == 0){$('.dataTables_info').hide();}
                        else{$('.dataTables_info').show();}
                    },
                    
                    "ajax": function(data, callback, settings) {
                        var searchData = {};
                        searchData.start = data.start;
                        searchData.length = data.length;
                        searchData.order = self.fields[data.order[0].column] + ' ' + data.order[0].dir;
                        var filter_dict = {};
                        var dtsr = '';
                        var selectedStatus = [];
                        if (data.search.value.length > 0) {
                            dtsr = (self.$el.find('#employee_exit_search_filter').val().trim());
                            //var vall = dtsr.split(',');
                            $('input:checkbox[name=employee_exit_status_group_filter]:checked').each(function(index){
                                selectedStatus[index] = $(this).val();
                            });
                            if(selectedStatus.length > 0){
                                filter_dict['status_filter']=selectedStatus;
                                filter_dict['company_id'] = self.$el.find("#company_select_id").val();
                                var dtsr_arr = dtsr.split(',')
                                if(JSON.stringify(dtsr_arr) == JSON.stringify(filter_dict['status_filter']))
                                {
                                    dtsr='';
                                }
                            }
                            filter_dict['global_search_value'] = (dtsr).trim();
                            searchData.search = JSON.stringify(filter_dict);
                        } else {
                            filter_dict['company_id'] = self.$el.find("#company_select_id").val();
                            $('input:checkbox[name=employee_exit_status_group_filter]:checked').each(function(index){
                                selectedStatus[index] = $(this).val();
                            });
                            if(selectedStatus.length > 0){
                                filter_dict['status_filter']=selectedStatus;
                            }
                            filter_dict['global_search_value'] = (dtsr).trim();
                            searchData.search = JSON.stringify(filter_dict);
                        }
                        // replacing quotes to avoid issue in query
                        searchData.search = searchData.search.replace("'", "''");
                        if (self.filter_dict) {
                            $("input[aria-controls=employee_profile_tree_view_table]").val(self.filter_dict['global_search_value'])
                        }
                        searchData.globalSearch = self.globalSearch;

                        rpc.query({
                            model: 'employee.exit.data',
                            method: 'get_exit_management_data',
                            args: [searchData],
                        }).then(function(result) {
                            console.log('exit management searchData',searchData);

                            totalRecords = result.count;
                            var resultData = {};
                            resultData['draw'] = data['draw'];
                            resultData['recordsTotal'] = totalRecords;
                            resultData['recordsFiltered'] = totalRecords;
                            resultData['data'] = result.data;
                            callback(resultData);
                            $('[data-bs-toggle="tooltip"]').each(function() {
                                var options = {html: true, title: $(this).attr('ttitle')};
                                $(this).tooltip(options);
                            });
                        });
                    },
                    
                    createdRow: function(row, data, index) {
                        if (self.filter_dict) {
                            $("input[aria-controls=employee_profile_tree_view_table]").val(self.filter_dict['global_search_value'])
                        }
                        if (!$(row).hasClass('employee_profile_tree')) {
                            var renRow = QWeb.render('employee_profile_exit_new_row', {res: data, session: session});
                            var newRow = jQuery.parseHTML(renRow)[1].cells;
                            var i = 0;
                            $(row).find('td').each(function() {
                                $(this).html(newRow[i].innerHTML);
                                $(this).attr("style",$(newRow[i]).attr("style")); 
                                i++;
                            });
                            $(row).attr('id', data[0]);
                            $(row).addClass('employee_profile_tree');
                        }
                        var count = 0;
                        $('[data-bs-toggle="tooltip"]').each(function() {
                            var options = {html: true, title: $(this).attr('ttitle')};
                            $(this).tooltip(options);
                        });
                    },
                    
                    deferLoading: totalRecords
                });
                
                self.$el.find('.dataTables_filter input').attr("placeholder", "Search...");
                self.$el.find('.dataTables_filter').hide();
                $('#employee_exit_search_filter').bind('keyup', function(event) {
					self.filter_dict['global_search_value'] = $('#employee_exit_search_filter').val();
                    var employee_profile_exit_tree_view_table_search = self.$el.find('#employee_profile_exit_tree_view_table').DataTable();
				    employee_profile_exit_tree_view_table_search.search(self.filter_dict).draw();
                });
            });
         },
         
         change_employee_exit_status_group_filter: function(event){
            var self = this;
            var filter_dict = {};
            var selectedStatus = [];
            
            if($(event.currentTarget).val()=='All'){
                $('input:checkbox[name=employee_exit_status_group_filter]').prop('checked',false);
                self.$el.find('#employee_ftr_all').prop('checked',true);
            }
            /*else if($(event.currentTarget).val()=='In Active'){
                $('input:checkbox[name=employee_exit_status_group_filter]').prop('checked',false)
                self.$el.find('#employee_ftr_inactive').prop('checked',true);
            }*/
            else{
                self.$el.find('#employee_ftr_all').prop('checked',false);
                //self.$el.find('#employee_ftr_inactive').prop('checked',false);
            }
            
            $('input:checkbox[name=employee_exit_status_group_filter]:checked').each(function(index){
                selectedStatus[index] = $(this).val();
            });
            filter_dict['status_filter']=selectedStatus;
            var employee_profile_table = self.$el.find('#employee_profile_exit_tree_view_table').DataTable();
                
            if(selectedStatus.length > 0){
                employee_profile_table.search(filter_dict['status_filter']).draw();
            }
            else{
                self.$el.find('#employee_ftr_all').prop('checked',true);
                employee_profile_table.search([]).draw();
            }
        },
         
        click_admin_create_employee_exit_form: function(event) {
            var self = this;
            self.do_action({
                'type': 'ir.actions.client',
                'tag': 'hr.xploria.employee.exit.form.view',
                'target': 'current',
                'id': self.form_action_id,
                'form_id': $(event.currentTarget).closest('tr').attr('id'),
                'is_create': true,
            });
            self.destroy();
        },
        
        open_employee_profile_form_view: function(event) {
            var self = this;
            sessionStorage.setItem('exit_data_id', JSON.stringify({
                "id": $(event.currentTarget).closest('tr').attr('id')
            }));
            self.do_action({
                'type': 'ir.actions.client',
                'tag': 'hr.xploria.employee.exit.form.view',
                'target': 'current',
                'form_id': $(event.currentTarget).closest('tr').attr('id'),
                'id': self.form_action_id,
            });
            self.destroy();
        },
         
        destroy: function() {
            $('.headerKeyAttributes').empty();
            this._super.apply(this, arguments);
        },
     });
     
     
     //Candidate Exit Form View
    var hrms_employee_exit_form_view_action = AbstractAction.extend({
        init: function(parent, options) {
            var self = this;
            self._super(parent, options);
            if (options && options['context'] && options['context']['is_employee'])
                self.is_employee = true;
            else
                self.is_employee = false;
            self.ExitId = options.form_id || false;
            self.is_create = options.is_create || false;
            if (self.is_create == false && self.is_employee == false) {
                if (sessionStorage.getItem('exit_data_id') === null) {
                    this.do_action({
                        type: 'ir.actions.client',
                        tag: 'hr.xploria.employee.exit.tree.view',
                        target: 'current',
                    });
                } else {
                    var employee_exit_session = JSON.parse(sessionStorage.getItem('exit_data_id'));
                    self.ExitId = employee_exit_session['id'];
                }
            }
        },

        events: {
            'click .evi-calender-alt-2': 'click_init_calendar_icon',
            'click #exit_form_back': 'click_exit_form_back',
            
            'click #delete_employee_exit_form': 'click_delete_employee_exit_form',
            'click #revoke_employee_exit_form': 'click_revoke_employee_exit_form',
            'click .revoke_save_employee_exit_form': 'click_revoke_save_employee_exit_form',
            'click .action_save_exit_form': 'click_action_save_exit_form',
            'click .action_submit_exit_form': 'click_action_submit_exit_form',
        },
        
        start: function() {
            var self = this;
            self.$el.empty();
            self.dpds = [{
                    'model': 'employee.exit.type',
                    'fields': ["id", "name"],
                    'filter': 'name',
                    'operator': 'ilike',
                    'elementId': '#employee_exit_type',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                },
            ];
            rpc.query({
                model: 'employee.exit.data',
                method: 'get_exit_management_details',
                args: [{
                    'employee_exit_id': parseInt(self.ExitId),
                    'is_employee': self.is_employee,
                }],
                }).then(function(result) {
                    var employee_exit_data = result['employee_exit_obj'];
                    var employee_worflow_comments = result['employee_workflow_obj'];
                    self.data = employee_exit_data || [];
                    $('.important_contact_li').hide();
                    $('.headerKeyAttributes').show();
                    $('.headerKeyAttributes').empty().append(QWeb.render('EmployeeExitFormHeader', {
                        session: session, recordId: self.ExitId, data: self.data
                    }));
                    self.$el.append(QWeb.render('EmployeeExitFormView', {
                        data: self.data, session: session, employee_worflow_comments: employee_worflow_comments,
                    }));
                    self.$el.find(".date-picker").each(function() {
                        $(this).datepicker({
                            format: 'dd/mm/yyyy',
                            autoclose: true,
                            todayBtn: "linked",
                            maxViewMode: 'years',
                        });
                    });
                    self.dpd_load(self.data);
                    if(self.data[3] != 'Initiated' && !session.is_admin && self.is_create==false){
                        self.$el.find('input').attr("disabled", true);
                        self.$el.find('select').attr("disabled", true);
                        CKEDITOR.on("instanceReady", function(event){
                        	if(CKEDITOR.instances['exit_reason_editor'] != undefined)
                        		CKEDITOR.instances['exit_reason_editor'].setReadOnly(true);
                        });
                        if(self.data[3] != 'Approved')
                            $('.header_buttons').attr("disabled", true);
                        else
                            $('.header_buttons:not(#revoke_employee_exit_form)').attr("disabled", true);
                    } else {
						CKEDITOR.on("instanceReady", function(event){
							if(CKEDITOR.instances['exit_reason_editor'] != undefined)
								CKEDITOR.instances['exit_reason_editor'].setReadOnly(false);
                        });
					}
                    if(self.data[3] != 'Initiated'){
                        $('.revoke_exit_profile_header').show();
                    }
                    
                });
            
        },
        
        
        click_init_calendar_icon : function(event){
            $(event.currentTarget).parent('a').siblings('input').focus();
            $(event.currentTarget).parent('a').siblings('input').datepicker('show');
        },
        
        click_exit_form_back: function(){
            var self = this;
            this.do_action({
                type: 'ir.actions.client',
                tag: 'hr.xploria.employee.exit.tree.view',
                target: 'current',
            });
            self.destroy();
        },
        
        click_action_submit_exit_form: function(){
            var self = this;
            var check_flag = true;
            var exitObj = self.get_form_data();
            if(RemoveHTMLTags(exitObj['exit_reason']).trim() == ''){
                self.$el.find("#cke_exit_reason_editor").addClass('border-danger');
                check_flag = false;
            } else {
         	   self.$el.find("#cke_exit_reason_editor").removeClass('border-danger');
            }
            if(!exitObj['exit_type_id']){
                self.$el.find("#employee_exit_type").siblings(".select9-container").find(".select9-selection").addClass('border-danger');
                check_flag = false;
            } else {
         	   self.$el.find("#employee_exit_type").siblings(".select9-container").find(".select9-selection").removeClass('border-danger');
            }
            if(check_flag == true){
            	swal({
                    title: "Warning",
                      text: "Do you really want to Submit the record ?",
                      type: "warning",
                      showCancelButton: true,
                      confirmButtonText: "Yes, Proceed!",
                      confirmButtonColor: "var(--color-primary-dft)",
                      closeOnConfirm: true,
                    },
                    function(isconfirm){
                    	if(isconfirm){
                    		rpc.query({
                                model: 'employee.exit.data', 
                                method: 'submit_employee_exit_data', 
                                args:[exitObj],
                            }).then(function(result){
                                   $.toast({
                                        heading: 'Success',
                                        text: "Saved Successfully",
                                        showHideTransition: 'slide',
                                        icon: 'success',
                                        position: 'top-right', 
                                        loader: true,  
                                        hideAfter : 3000, 
                                        stack : 1,
                                        loaderBg: '#FFB91D'  
                                    });
                                    self.ExitId = false;
                                    self.do_action({
                                        type: 'ir.actions.client',
                                        tag: 'hr.xploria.employee.exit.tree.view',
                                        target: 'current',
                                    });
                                    self.destroy();
                            });
                    	}
                    })
            }
        },
        
        click_delete_employee_exit_form: function(){
            var self = this;
            var data = {};
            data['record_id'] = parseInt(self.ExitId);
            swal({
                title: "Warning",
                  text: "Do you really want to Delete?",
                  type: "warning",
                  showCancelButton: true,
                  confirmButtonText: "Yes, Proceed!",
                  confirmButtonColor: "var(--color-primary-dft)",
                  closeOnConfirm: true,
                },
                function(isconfirm){
                if(isconfirm){
                    rpc.query({
                            model: 'employee.exit.data', 
                            method: 'delete_employee_leave_data', 
                            args:[data],
                        }).then(function(result){ 
                    $.toast({
                        heading: 'Success',
                        text: 'Deleted Successfully',
                        showHideTransition: 'slide',
                        icon: 'success',
                        position: 'top-right', 
                        loader: true,  
                        stack : 1,
                        hideAfter : 5000, 
                        loaderBg: '#FFB91D'  
                    });
                    self.LeaveId = false;
                    self.do_action({
                        type: 'ir.actions.client',
                        tag: 'hr.xploria.employee.exit.tree.view',
                        target: 'current',
                    });
                    self.destroy();
                     });
                }
            });
        },
        
        click_revoke_employee_exit_form: function(){
            var self = this;
            self.$el.find("#modalRevokeEmployeesExitData #exit_revoke_comments_editor").val('');
            self.$el.find("#modalRevokeEmployeesExitData").modal("show");
            CKEDITOR.on("instanceReady", function(event){
            	if(CKEDITOR.instances['exit_revoke_comments_editor'] != undefined)
            		CKEDITOR.instances['exit_revoke_comments_editor'].setData('');
            });
        },
        
        click_revoke_save_employee_exit_form: function(){
            var self = this;
            var data = {};
            data['exit_id'] = self.ExitId;
            data['comments'] = self.$el.find("#exit_revoke_comments_editor").val()
            swal({
                title: "Warning",
                  text: "Do you really want to Revoke?",
                  type: "warning",
                  showCancelButton: true,
                  confirmButtonText: "Yes, Proceed!",
                  confirmButtonColor: "var(--color-primary-dft)",
                  closeOnConfirm: true,
                },
                function(isconfirm){
                if(isconfirm){
                    rpc.query({
                            model: 'employee.exit.data', 
                            method: 'revoke_employee_leave_data', 
                            args:[data],
                        }).then(function(result){ 
                    $.toast({
                        heading: 'Success',
                        text: 'Revoked Successfully',
                        showHideTransition: 'slide',
                        icon: 'success',
                        position: 'top-right', 
                        loader: true,  
                        stack : 1,
                        hideAfter : 5000, 
                        loaderBg: '#FFB91D'  
                    });
                    self.start();
                     });
                }
            });
        },
        
        click_action_save_exit_form: function(){
            var self = this;
            var check_flag = true;
            var exitObj = self.get_form_data();
            if(RemoveHTMLTags(exitObj['exit_reason']).trim() == ''){
                self.$el.find("#cke_exit_reason_editor").addClass('border-danger');
                check_flag = false;
            } else {
         	   self.$el.find("#cke_exit_reason_editor").removeClass('border-danger');
            }
            if(!exitObj['exit_type_id']){
                self.$el.find("#employee_exit_type").siblings(".select9-container").find(".select9-selection").addClass('border-danger');
                check_flag = false;
            } else {
         	   self.$el.find("#employee_exit_type").siblings(".select9-container").find(".select9-selection").removeClass('border-danger');
            }
            if(check_flag == true){
               rpc.query({
                    model: 'employee.exit.data', 
                    method: 'save_employee_exit_data', 
                    args:[exitObj],
                }).then(function(result){ 
                       $.toast({
                            heading: 'Success',
                            text: "Saved Successfully",
                            showHideTransition: 'slide',
                            icon: 'success',
                            position: 'top-right', 
                            loader: true,  
                            hideAfter : 3000, 
                            stack : 1,
                            loaderBg: '#FFB91D'  
                        });
                        self.ExitId = result;
                        self.start();
                });
            }
        },
        
        get_form_data: function(event){
           var self = this; 
           var data = {};
           data['id'] = parseInt(self.ExitId);
           data['exit_reason'] = CKEDITOR.instances['exit_reason_editor'].getData();
           data['exit_type_id'] = self.$el.find("#employee_exit_type").val(); 
           return data;
        },
        
        dpd_load: function(data) {
            var self = this;
            var dpds = self.dpds;
            $.each(dpds, function(index) {
                var dpd = dpds[index];
                if ($(dpd.elementId).closest('.modal-content').length != 0)
                    var dropdownParent = $(dpd.elementId).closest('.modal-content');
                else
                    var dropdownParent = $(document.body)
                self.$(dpd.elementId).select9({
                    ajax: {
                        url: function(params) {
                            return '/FetchDropdownData';
                        },
                        quietMillis: 200,
                        data: function(params) {
                            var query = {
                                search: params.term, //search term
                                page: params.page - 1 || 0, // page number
                                fields: dpd.fields,
                                model: dpd.model,
                                filterFields: dpd.filter,
                                operator: dpd.operator,
                                sorting_field: dpd.sorting_field
                            }
                            if (dpd.elementId == '#employee_exit_type') {
                                query['current_field_id'] = dpd.elementId;
                            }
                            return query;
                        },
                        processResults: function(data, params) {
                            var results = [];
                            //var index = 0
                            var total_count = 0;
                            var page = params.page || 1;
                            var ip_data = jQuery.parseJSON(data)
                            total_count = ip_data.total_count
                            return {
                                results: ip_data.results,
                                pagination: {
                                    more: (page * 10) < total_count
                                }
                            };
                        }
                    },
                    dropdownParent: dropdownParent
                }).on('select9:opening', function(e) {
                    $(this).data('select9').$dropdown.find(':input.select9-search__field').attr('placeholder', 'Search...');
                });
            });
        },
        
        destroy: function() {
            $('.headerKeyAttributes').empty();
           /* CKEDITOR.on("instanceReady", function(event){
                CKEDITOR.instances['exit_reason_editor'].destroy();
            });*/
            if (CKEDITOR.instances.exit_reason_editor)
                CKEDITOR.instances['exit_reason_editor'].destroy();
            this._super.apply(this, arguments);
        },
        
    });
     
     
     // Add Exteneded Action to Core Registry
    core.action_registry.add('hr.xploria.employee.exit.tree.view', hrms_employee_exit_tree_view_action);
    core.action_registry.add('hr.xploria.employee.exit.form.view', hrms_employee_exit_form_view_action);
    
});